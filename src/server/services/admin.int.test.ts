import { randomUUID } from "node:crypto";
import { and, eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { account, auditLog, groups, groupTeachers, moduleVersions, user, verification } from "@/server/db/schema";
import {
  adminJournal,
  assignTeacher,
  createGroup,
  createTeacher,
  getSettings,
  listGroups,
  listModulesWithVersions,
  listTeachers,
  publishFromSource,
  renameGroup,
  resendTeacherInvite,
  setTeamThreshold,
  SOURCE_MODULES,
  unassignTeacher,
} from "./admin";
import { publishModule } from "./content";
import { teacherGroups } from "./teacher";
import { TeamError, teamThreshold, type Actor } from "./teams";

const run = randomUUID().slice(0, 8);
const admin: Actor = { id: `aa-${run}`, role: "admin" };
const teacher: Actor = { id: `at-${run}`, role: "teacher" };
const student: Actor = { id: `as-${run}`, role: "student" };
/** A session that still claims admin, but the account was demoted in the DB. */
const forged: Actor = { id: teacher.id, role: "admin" };
const newTeacherEmail = `new-teacher-${run}@test.local`;
const createdGroups: string[] = [];
let createdTeacherId = "";

beforeAll(async () => {
  for (const a of [admin, teacher, student])
    await db.insert(user).values({ id: a.id, name: `Тест ${a.id}`, email: `${a.id}@test.local`, emailVerified: true, role: a.role, nickname: a.id });
  // make the DB match the sources first, so the idempotency test never creates a version owned by a test user
  for (const m of SOURCE_MODULES) await publishModule(m, null);
});

afterAll(async () => {
  const users = [admin.id, teacher.id, student.id, ...(createdTeacherId ? [createdTeacherId] : [])];
  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table audit_log disable trigger audit_log_append_only`);
    await tx.delete(auditLog).where(inArray(auditLog.actorId, users));
    if (createdGroups.length) await tx.delete(auditLog).where(inArray(auditLog.groupId, createdGroups));
    await tx.execute(sql`alter table audit_log enable trigger audit_log_append_only`);
  });
  if (createdTeacherId) await db.delete(verification).where(eq(verification.value, createdTeacherId));
  await db.delete(user).where(inArray(user.id, users));
  if (createdGroups.length) await db.delete(groups).where(inArray(groups.id, createdGroups));
});

async function mailpitMessagesTo(email: string) {
  const res = await fetch(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
  if (!res.ok) return [];
  const body = (await res.json()) as { messages: { Subject: string }[] };
  return body.messages;
}

describe("admin authorization", () => {
  const someId = randomUUID();
  const commands: [string, (a: Actor) => Promise<unknown>][] = [
    ["listGroups", (a) => listGroups(a)],
    ["createGroup", (a) => createGroup(a, `x-${run}`)],
    ["renameGroup", (a) => renameGroup(a, someId, "Новое имя")],
    ["listTeachers", (a) => listTeachers(a)],
    ["createTeacher", (a) => createTeacher(a, { name: "Не создастся", email: `nope-${run}@test.local` })],
    ["resendTeacherInvite", (a) => resendTeacherInvite(a, teacher.id)],
    ["assignTeacher", (a) => assignTeacher(a, teacher.id, someId)],
    ["unassignTeacher", (a) => unassignTeacher(a, teacher.id, someId)],
    ["listModulesWithVersions", (a) => listModulesWithVersions(a)],
    ["publishFromSource", (a) => publishFromSource(a)],
    ["getSettings", (a) => getSettings(a)],
    ["setTeamThreshold", (a) => setTeamThreshold(a, 10)],
    ["adminJournal", (a) => adminJournal(a)],
  ];
  for (const [name, cmd] of commands) {
    it(`${name}: refused for student, teacher and a demoted account`, async () => {
      for (const a of [student, teacher, forged]) {
        const err = await cmd(a).then(
          () => null,
          (e: unknown) => e,
        );
        expect(err, `${name} as ${a.role}/${a.id}`).toBeInstanceOf(TeamError);
        expect((err as TeamError).code).toBe("FORBIDDEN");
      }
    });
  }

  it("refused commands change nothing", async () => {
    expect(await db.select().from(user).where(eq(user.email, `nope-${run}@test.local`))).toHaveLength(0);
    expect(await db.select().from(groups).where(eq(groups.name, `x-${run}`))).toHaveLength(0);
    expect(await teamThreshold()).not.toBe(10);
  });
});

describe("groups", () => {
  it("creates, renames, rejects duplicates and bad names; every change is audited", async () => {
    const g = await createGroup(admin, `  Группа ${run}  `);
    createdGroups.push(g.id);
    expect(g.name).toBe(`Группа ${run}`);
    await expect(createGroup(admin, `группа ${run}`)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(createGroup(admin, "x")).rejects.toMatchObject({ code: "RULES" });
    await renameGroup(admin, g.id, `Группа ${run}-2`);
    const { groups: list } = await listGroups(admin);
    expect(list.find((x) => x.id === g.id)).toMatchObject({ name: `Группа ${run}-2`, students: 0, teachers: [] });
    const log = await db.select().from(auditLog).where(eq(auditLog.entityId, g.id));
    expect(log.map((l) => l.action).sort()).toEqual(["admin.group.created", "admin.group.renamed"]);
  });

  it("assigns and unassigns a teacher (idempotent); the teacher sees the group", async () => {
    const g = await createGroup(admin, `Назначения ${run}`);
    createdGroups.push(g.id);
    expect(await assignTeacher(admin, teacher.id, g.id)).toEqual({ changed: true });
    expect(await assignTeacher(admin, teacher.id, g.id)).toEqual({ changed: false });
    expect((await teacherGroups(teacher)).map((x) => x.id)).toContain(g.id);
    await expect(assignTeacher(admin, student.id, g.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await unassignTeacher(admin, teacher.id, g.id)).toEqual({ changed: true });
    expect(await db.select().from(groupTeachers).where(eq(groupTeachers.groupId, g.id))).toHaveLength(0);
    const log = await db.select({ action: auditLog.action }).from(auditLog).where(and(eq(auditLog.groupId, g.id), like(auditLog.action, "admin.teacher.%")));
    expect(log.map((l) => l.action).sort()).toEqual(["admin.teacher.assigned", "admin.teacher.unassigned"]);
  });
});

describe("teacher accounts", () => {
  it("creates a verified teacher with a credential, issues a password-set token and emails it", async () => {
    const r = await createTeacher(admin, { name: "Ольга Новикова", email: `  ${newTeacherEmail.toUpperCase()} ` });
    createdTeacherId = r.id;
    expect(r).toMatchObject({ email: newTeacherEmail, emailSent: true });
    const [u] = await db.select().from(user).where(eq(user.id, r.id));
    expect(u).toMatchObject({ role: "teacher", emailVerified: true, name: "Ольга Новикова" });
    const [acc] = await db.select().from(account).where(eq(account.userId, r.id));
    expect(acc).toMatchObject({ providerId: "credential", accountId: r.id });
    expect(acc.password).toBeTruthy();

    const tokens = await db.select().from(verification).where(and(eq(verification.value, r.id), like(verification.identifier, "reset-password:%")));
    expect(tokens).toHaveLength(1);

    let mails: { Subject: string }[] = [];
    for (let i = 0; i < 20 && !mails.length; i++) {
      mails = await mailpitMessagesTo(newTeacherEmail);
      if (!mails.length) await new Promise((res) => setTimeout(res, 250));
    }
    expect(mails[0]?.Subject).toBe("CatHead: вас пригласили преподавателем");

    // the link really lets the teacher choose a password and sign in
    const token = tokens[0].identifier.slice("reset-password:".length);
    await auth.api.resetPassword({ body: { token, newPassword: "teacher-own-pass-1" } });
    const signIn = await auth.api.signInEmail({ body: { email: newTeacherEmail, password: "teacher-own-pass-1" } });
    expect(signIn.user.id).toBe(r.id);
    expect((await listTeachers(admin)).find((t) => t.id === r.id)).toMatchObject({ signedIn: true, groupIds: [] });

    const [log] = await db.select().from(auditLog).where(and(eq(auditLog.entityId, r.id), eq(auditLog.action, "admin.teacher.created")));
    expect(log.meta).toMatchObject({ email: newTeacherEmail, emailSent: true });
  });

  it("rejects a taken email and invalid input", async () => {
    await expect(createTeacher(admin, { name: "Дубль", email: newTeacherEmail })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(createTeacher(admin, { name: "Нет почты", email: "not-an-email" })).rejects.toMatchObject({ code: "RULES" });
    await expect(createTeacher(admin, { name: "", email: `e-${run}@test.local` })).rejects.toMatchObject({ code: "RULES" });
  });
});

describe("modules", () => {
  it("publishing unchanged sources is idempotent: no new versions", async () => {
    const before = await db.select({ n: sql<number>`count(*)::int` }).from(moduleVersions);
    const first = await publishFromSource(admin);
    const second = await publishFromSource(admin);
    expect(first.every((r) => !r.changed)).toBe(true);
    expect(second.map((r) => r.versionNo)).toEqual(first.map((r) => r.versionNo));
    const after = await db.select({ n: sql<number>`count(*)::int` }).from(moduleVersions);
    expect(after[0].n).toBe(before[0].n);
    const mods = await listModulesWithVersions(admin);
    for (const r of first) expect(mods.find((m) => m.slug === r.slug)?.current?.versionNo).toBe(r.versionNo);
    const log = await db.select().from(auditLog).where(and(eq(auditLog.actorId, admin.id), eq(auditLog.action, "admin.modules.published")));
    expect(log).toHaveLength(2);
  });
});

describe("settings", () => {
  it("validates the team threshold (integer 0..100) and audits the change", async () => {
    const original = await teamThreshold();
    try {
      for (const bad of [-1, 101, 50.5, Number.NaN, "50", null])
        await expect(setTeamThreshold(admin, bad), String(bad)).rejects.toMatchObject({ code: "RULES" });
      expect(await teamThreshold()).toBe(original);
      const next = original === 0 ? 1 : 0;
      expect(await setTeamThreshold(admin, next)).toEqual({ value: next, changed: true });
      expect((await getSettings(admin)).teamThreshold).toBe(next);
      expect(await setTeamThreshold(admin, next)).toEqual({ value: next, changed: false });
      expect(await setTeamThreshold(admin, 100)).toMatchObject({ changed: true });
      const journal = await adminJournal(admin);
      expect(journal[0]).toMatchObject({ action: "admin.settings.team_threshold", meta: { from: next, to: 100 } });
      expect(journal.every((j) => j.action.startsWith("admin."))).toBe(true);
    } finally {
      await setTeamThreshold(admin, original);
    }
  });
});
