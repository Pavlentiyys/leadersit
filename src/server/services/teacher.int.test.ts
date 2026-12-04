import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { courses, enrollments, groups, groupTeachers, modules, user } from "@/server/db/schema";
import { listModules } from "./attempts";
import { registerInput, registerStudent } from "./registration";
import { createInvite, csvCell, generateCode, gradebookCsv, revokeInvite, setSchedule } from "./teacher";
import { TeamError, type Actor } from "./teams";

const run = randomUUID().slice(0, 8);
const teacher: Actor = { id: `tt-${run}`, role: "teacher" };
const stranger: Actor = { id: `tx-${run}`, role: "teacher" };
const student = `ts-${run}`;
let groupId = "";

beforeAll(async () => {
  const [c] = await db.select().from(courses).limit(1);
  [{ id: groupId }] = await db.insert(groups).values({ courseId: c.id, name: `tg-${run}` }).returning();
  for (const [id, role] of [
    [teacher.id, "teacher"],
    [stranger.id, "teacher"],
    [student, "student"],
  ] as const)
    await db.insert(user).values({ id, name: `Тест ${id}`, email: `${id}@test.local`, emailVerified: true, role, nickname: id });
  await db.insert(groupTeachers).values({ groupId, teacherId: teacher.id });
  await db.insert(enrollments).values({ userId: student, groupId });
});

afterAll(async () => {
  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table audit_log disable trigger audit_log_append_only`);
    await tx.execute(sql`delete from audit_log where group_id = ${groupId}`);
    await tx.delete(user).where(inArray(user.id, [teacher.id, stranger.id, student]));
    await tx.delete(groups).where(eq(groups.id, groupId));
    await tx.execute(sql`alter table audit_log enable trigger audit_log_append_only`);
  });
});

describe("teacher tools", () => {
  it("csv cells neutralise formulas and quotes; codes avoid ambiguous characters", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("-5")).toBe(`"'-5"`);
    expect(csvCell(42)).toBe(`"42"`);
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  });

  it("a future open date locks the module for the group", async () => {
    const [m1] = await db.select().from(modules).where(eq(modules.slug, "styles"));
    await setSchedule(teacher, groupId, m1.id, new Date(Date.now() + 7 * 864e5), null);
    expect((await listModules(student)).find((m) => m.slug === "styles")?.access.state).toBe("locked-date");
    await setSchedule(teacher, groupId, m1.id, null, null);
    expect((await listModules(student)).find((m) => m.slug === "styles")?.access.state).toBe("open");
  });

  it("another teacher can neither export the gradebook nor create codes", async () => {
    await expect(gradebookCsv(stranger, groupId)).rejects.toBeInstanceOf(TeamError);
    await expect(createInvite(stranger, groupId, 10, null)).rejects.toBeInstanceOf(TeamError);
    const csv = await gradebookCsv(teacher, groupId);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"Тест ${student}"`);
  });

  it("a revoked code no longer admits anyone", async () => {
    const inv = await createInvite(teacher, groupId, 5, null);
    await revokeInvite(teacher, inv.id);
    const r = await registerStudent(
      registerInput.parse({ email: `new-${run}@test.local`, password: "password-123", firstName: "А", lastName: "Б", nickname: `n${run}`, inviteCode: inv.code, consent: true }),
      {},
    );
    expect(r).toMatchObject({ ok: false, field: "inviteCode" });
  });
});
