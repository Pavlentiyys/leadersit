import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, like, sql } from "drizzle-orm";
import type { z } from "zod";
import { groupName, teacherInput, thresholdInput } from "@/domain/admin";
import { m1 } from "@/content/seed/m1";
import { m2 } from "@/content/seed/m2";
import { auth } from "@/server/auth";
import { mailEnabled } from "@/server/env";
import { db } from "@/server/db";
import { account, auditLog, courses, enrollments, groups, groupTeachers, moduleAttempts, modules, moduleVersions, session, settings, user } from "@/server/db/schema";
import { ContentValidationError, publishModule } from "./content";
import { audit, TeamError, teamThreshold, type Actor } from "./teams";

/** Modules defined in code (src/content/seed) that «Опубликовать из исходников» republishes. */
export const SOURCE_MODULES = [m1, m2];

/** Every admin command is logged under this prefix, so the admin journal is one indexed filter. */
export const ADMIN_ACTION_PREFIX = "admin.";

/**
 * Authorization lives here, not only in the page/action: the role is re-read from the database,
 * so an account demoted after signing in loses admin rights immediately.
 */
export async function assertAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new TeamError("FORBIDDEN", "Только для администратора");
  const [row] = await db.select({ role: user.role }).from(user).where(eq(user.id, actor.id)).limit(1);
  if (row?.role !== "admin") throw new TeamError("FORBIDDEN", "Только для администратора");
}

/* ───────── validation ───────── */

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new TeamError("RULES", r.error.issues[0]?.message ?? "Проверьте поля");
  return r.data;
}

/* ───────── groups ───────── */

async function currentCourse() {
  const [c] = await db.select().from(courses).orderBy(asc(courses.createdAt)).limit(1);
  if (!c) throw new TeamError("NOT_FOUND", "Курс не создан — запустите seed");
  return c;
}

export async function listGroups(actor: Actor) {
  await assertAdmin(actor);
  const course = await currentCourse();
  const gs = await db.select().from(groups).where(eq(groups.courseId, course.id)).orderBy(asc(groups.createdAt));
  const ids = gs.length ? gs.map((g) => g.id) : [randomUUID()];
  const students = await db
    .select({ groupId: enrollments.groupId, n: sql<number>`count(*)::int` })
    .from(enrollments)
    .where(inArray(enrollments.groupId, ids))
    .groupBy(enrollments.groupId);
  const teachers = await db
    .select({ groupId: groupTeachers.groupId, id: user.id, name: user.name })
    .from(groupTeachers)
    .innerJoin(user, eq(user.id, groupTeachers.teacherId))
    .where(inArray(groupTeachers.groupId, ids))
    .orderBy(asc(user.name));
  return {
    course: { id: course.id, title: course.title, semester: course.semester },
    groups: gs.map((g) => ({
      id: g.id,
      name: g.name,
      createdAt: g.createdAt,
      students: students.find((s) => s.groupId === g.id)?.n ?? 0,
      teachers: teachers.filter((t) => t.groupId === g.id).map((t) => ({ id: t.id, name: t.name })),
    })),
  };
}

async function assertNameFree(courseId: string, name: string, exceptId?: string) {
  const [dup] = await db
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.courseId, courseId), sql`lower(${groups.name}) = lower(${name})`))
    .limit(1);
  if (dup && dup.id !== exceptId) throw new TeamError("CONFLICT", "Группа с таким названием уже есть");
}

export async function createGroup(actor: Actor, rawName: string) {
  await assertAdmin(actor);
  const name = parse(groupName, rawName);
  const course = await currentCourse();
  await assertNameFree(course.id, name);
  const [g] = await db.insert(groups).values({ courseId: course.id, name, createdBy: actor.id }).returning();
  await audit(actor.id, "admin.group.created", "group", g.id, g.id, { name });
  return g;
}

export async function renameGroup(actor: Actor, groupId: string, rawName: string) {
  await assertAdmin(actor);
  const name = parse(groupName, rawName);
  const [g] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
  if (!g) throw new TeamError("NOT_FOUND", "Группа не найдена");
  if (g.name === name) return g;
  await assertNameFree(g.courseId, name, g.id);
  const [row] = await db.update(groups).set({ name }).where(eq(groups.id, groupId)).returning();
  await audit(actor.id, "admin.group.renamed", "group", groupId, groupId, { from: g.name, to: name });
  return row;
}

/* ───────── teachers ───────── */

export async function listTeachers(actor: Actor) {
  await assertAdmin(actor);
  const ts = await db
    .select({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt })
    .from(user)
    .where(eq(user.role, "teacher"))
    .orderBy(asc(user.name));
  const links = await db
    .select({ teacherId: groupTeachers.teacherId, groupId: groupTeachers.groupId })
    .from(groupTeachers)
    .where(inArray(groupTeachers.teacherId, ts.length ? ts.map((t) => t.id) : ["-"]));
  // A session row is the honest signal that the teacher has set a password and signed in.
  const signedIn = await db
    .selectDistinct({ userId: session.userId })
    .from(session)
    .where(inArray(session.userId, ts.length ? ts.map((t) => t.id) : ["-"]));
  const seen = new Set(signedIn.map((r) => r.userId));
  return ts.map((t) => ({ ...t, groupIds: links.filter((l) => l.teacherId === t.id).map((l) => l.groupId), signedIn: seen.has(t.id) }));
}

/** Sends the «set your password» link (Better Auth reset flow). Server-side call → invitation wording. */
async function sendPasswordLink(email: string) {
  if (!mailEnabled) return false;
  try {
    await auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" } });
    return true;
  } catch (e) {
    console.error("teacher invite email failed", e);
    return false;
  }
}

/**
 * Creates a verified teacher account with an unguessable random password nobody knows, then emails a
 * password-set link. The account and its credential row are written in one transaction, so a failure
 * never leaves a half-created teacher.
 */
export async function createTeacher(actor: Actor, input: unknown) {
  await assertAdmin(actor);
  const { name, email } = parse(teacherInput, input);
  const [taken] = await db.select({ id: user.id }).from(user).where(sql`lower(${user.email}) = ${email}`).limit(1);
  if (taken) throw new TeamError("CONFLICT", "Пользователь с такой почтой уже есть");

  const ctx = await auth.$context;
  const hash = await ctx.password.hash(randomBytes(32).toString("base64url"));
  const id = randomUUID().replace(/-/g, "");
  await db.transaction(async (tx) => {
    await tx.insert(user).values({ id, name, email, emailVerified: true, role: "teacher" });
    await tx.insert(account).values({ id: randomUUID().replace(/-/g, ""), accountId: id, providerId: "credential", userId: id, password: hash });
  });
  const emailSent = await sendPasswordLink(email);
  await audit(actor.id, "admin.teacher.created", "user", id, null, { name, email, emailSent });
  return { id, name, email, emailSent };
}

export async function resendTeacherInvite(actor: Actor, teacherId: string) {
  await assertAdmin(actor);
  const t = await teacherById(teacherId);
  const emailSent = await sendPasswordLink(t.email);
  await audit(actor.id, "admin.teacher.invite_resent", "user", t.id, null, { email: t.email, emailSent });
  return { emailSent };
}

async function teacherById(teacherId: string) {
  const [t] = await db.select({ id: user.id, name: user.name, email: user.email, role: user.role }).from(user).where(eq(user.id, teacherId)).limit(1);
  if (!t || t.role !== "teacher") throw new TeamError("NOT_FOUND", "Преподаватель не найден");
  return t;
}

async function groupById(groupId: string) {
  const [g] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
  if (!g) throw new TeamError("NOT_FOUND", "Группа не найдена");
  return g;
}

export async function assignTeacher(actor: Actor, teacherId: string, groupId: string) {
  await assertAdmin(actor);
  const [t, g] = await Promise.all([teacherById(teacherId), groupById(groupId)]);
  const [row] = await db.insert(groupTeachers).values({ groupId, teacherId }).onConflictDoNothing().returning();
  if (row) await audit(actor.id, "admin.teacher.assigned", "group", g.id, g.id, { teacherId: t.id, teacher: t.name, group: g.name });
  return { changed: !!row };
}

export async function unassignTeacher(actor: Actor, teacherId: string, groupId: string) {
  await assertAdmin(actor);
  const [t, g] = await Promise.all([teacherById(teacherId), groupById(groupId)]);
  const rows = await db
    .delete(groupTeachers)
    .where(and(eq(groupTeachers.groupId, groupId), eq(groupTeachers.teacherId, teacherId)))
    .returning();
  if (rows.length) await audit(actor.id, "admin.teacher.unassigned", "group", g.id, g.id, { teacherId: t.id, teacher: t.name, group: g.name });
  return { changed: rows.length > 0 };
}

/* ───────── modules ───────── */

export async function listModulesWithVersions(actor: Actor) {
  await assertAdmin(actor);
  const mods = await db.select().from(modules).orderBy(asc(modules.orderIdx));
  const versions = await db
    .select({
      id: moduleVersions.id,
      moduleId: moduleVersions.moduleId,
      versionNo: moduleVersions.versionNo,
      sha: moduleVersions.contentSha256,
      publishedAt: moduleVersions.publishedAt,
      publishedBy: user.name,
    })
    .from(moduleVersions)
    .leftJoin(user, eq(user.id, moduleVersions.publishedBy))
    .orderBy(desc(moduleVersions.versionNo));
  const inProgress = await db
    .select({ versionId: moduleAttempts.moduleVersionId, n: sql<number>`count(*)::int` })
    .from(moduleAttempts)
    .where(eq(moduleAttempts.status, "in_progress"))
    .groupBy(moduleAttempts.moduleVersionId);
  return mods.map((m) => {
    const history = versions
      .filter((v) => v.moduleId === m.id)
      .map((v) => ({ ...v, sha: v.sha.slice(0, 10), current: v.id === m.currentVersionId, inProgress: inProgress.find((p) => p.versionId === v.id)?.n ?? 0 }));
    const current = history.find((v) => v.current) ?? null;
    return { id: m.id, slug: m.slug, order: m.orderIdx, title: m.title, current, history };
  });
}

export type PublishResult = { slug: string; title: string; versionNo: number; changed: boolean };

/** Re-publishes the code-defined content. Idempotent: unchanged content creates no version. */
export async function publishFromSource(actor: Actor): Promise<PublishResult[]> {
  await assertAdmin(actor);
  const results: PublishResult[] = [];
  for (const mod of SOURCE_MODULES) {
    try {
      const r = await publishModule(mod, actor.id);
      results.push({ slug: mod.slug, title: mod.title, versionNo: r.versionNo, changed: r.changed });
    } catch (e) {
      if (e instanceof ContentValidationError) throw new TeamError("RULES", `«${mod.title}»: ${e.message}`);
      throw e;
    }
  }
  await audit(actor.id, "admin.modules.published", "module", null, null, {
    results: results.map((r) => ({ slug: r.slug, versionNo: r.versionNo, changed: r.changed })),
  });
  return results;
}

/* ───────── settings ───────── */

export async function getSettings(actor: Actor) {
  await assertAdmin(actor);
  return { teamThreshold: await teamThreshold() };
}

/**
 * Applies to future checks only: team formation and status refreshes read the threshold when they run;
 * nothing already decided (formed teams, rejected requests) is re-evaluated by this change.
 */
export async function setTeamThreshold(actor: Actor, value: unknown) {
  await assertAdmin(actor);
  const next = parse(thresholdInput, value);
  const prev = await teamThreshold();
  if (prev === next) return { value: next, changed: false };
  await db.insert(settings).values({ key: "team_threshold", value: next }).onConflictDoUpdate({ target: settings.key, set: { value: next } });
  await audit(actor.id, "admin.settings.team_threshold", "settings", "team_threshold", null, { from: prev, to: next });
  return { value: next, changed: true };
}

/* ───────── journal ───────── */

export async function adminJournal(actor: Actor, limit = 50) {
  await assertAdmin(actor);
  return db
    .select({ id: auditLog.id, action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, meta: auditLog.meta, at: auditLog.createdAt, actorName: user.name })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(like(auditLog.action, `${ADMIN_ACTION_PREFIX}%`))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}
