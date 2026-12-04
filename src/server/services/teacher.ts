import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { auditLog, enrollments, groups, groupTeachers, scoreEvents, teams, user } from "@/server/db/schema";
import { audit, ratingFor, TeamError, type Actor } from "./teams";

export async function teacherGroups(actor: Actor) {
  if (actor.role === "admin") return db.select().from(groups);
  return db
    .select({ id: groups.id, name: groups.name, courseId: groups.courseId, createdBy: groups.createdBy, createdAt: groups.createdAt })
    .from(groups)
    .innerJoin(groupTeachers, eq(groupTeachers.groupId, groups.id))
    .where(eq(groupTeachers.teacherId, actor.id));
}

export async function assertTeachesGroup(actor: Actor, groupId: string) {
  if (actor.role === "admin") return;
  if (actor.role !== "teacher") throw new TeamError("FORBIDDEN", "Только для преподавателя");
  const [t] = await db.select().from(groupTeachers).where(and(eq(groupTeachers.groupId, groupId), eq(groupTeachers.teacherId, actor.id))).limit(1);
  if (!t) throw new TeamError("FORBIDDEN", "Это не ваша группа");
}

/** FR-07 / TC-09: the teacher awards or deducts points; the rating recalculates from events. */
export async function addPoints(actor: Actor, studentId: string, points: number, reason: string) {
  const [e] = await db.select().from(enrollments).where(eq(enrollments.userId, studentId)).limit(1);
  if (!e) throw new TeamError("NOT_FOUND", "Студент не найден");
  await assertTeachesGroup(actor, e.groupId);
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 100) throw new TeamError("RULES", "Баллы — целое число от −100 до 100, не ноль");
  const why = reason.trim();
  if (why.length < 3) throw new TeamError("RULES", "Укажите причину");
  const [ev] = await db.insert(scoreEvents).values({ userId: studentId, points, reason: why, actorId: actor.id }).returning();
  await audit(actor.id, "score.added", "user", studentId, e.groupId, { points, reason: why });
  return { event: ev, rating: await ratingFor(studentId) };
}

export async function groupStudents(actor: Actor, groupId: string) {
  await assertTeachesGroup(actor, groupId);
  const rows = await db
    .select({ id: user.id, name: user.name, nickname: user.nickname, email: user.email })
    .from(enrollments)
    .innerJoin(user, eq(user.id, enrollments.userId))
    .where(eq(enrollments.groupId, groupId));
  return Promise.all(rows.map(async (r) => ({ ...r, rating: await ratingFor(r.id) })));
}

export async function groupTeams(actor: Actor, groupId: string) {
  await assertTeachesGroup(actor, groupId);
  return db.select().from(teams).where(eq(teams.groupId, groupId));
}

export async function groupActivity(actor: Actor, groupIds: string[], limit = 100) {
  for (const g of groupIds) await assertTeachesGroup(actor, g);
  if (!groupIds.length) return [];
  return db
    .select({ id: auditLog.id, action: auditLog.action, entity: auditLog.entity, meta: auditLog.meta, at: auditLog.createdAt, actor: user.nickname, actorName: user.name })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(inArray(auditLog.groupId, groupIds))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}
