import "server-only";
import { randomInt } from "node:crypto";
import { asc as ascOrder, isNull } from "drizzle-orm";
import { groupModuleSchedule, inviteCodes, moduleResults, modules } from "@/server/db/schema";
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

/* ───────── invite codes ───────── */


const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L — easy to dictate in class

export function generateCode() {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${part()}-${part()}`;
}

export async function listInvites(actor: Actor, groupId: string) {
  await assertTeachesGroup(actor, groupId);
  return db.select().from(inviteCodes).where(eq(inviteCodes.groupId, groupId)).orderBy(desc(inviteCodes.createdAt));
}

export async function createInvite(actor: Actor, groupId: string, maxUses: number, expiresAt: Date | null) {
  await assertTeachesGroup(actor, groupId);
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 500) throw new TeamError("RULES", "Число использований — от 1 до 500");
  if (expiresAt && expiresAt.getTime() < Date.now()) throw new TeamError("RULES", "Срок действия уже прошёл");
  for (let i = 0; i < 5; i++) {
    const code = generateCode();
    const [row] = await db.insert(inviteCodes).values({ code, groupId, createdBy: actor.id, maxUses, expiresAt }).onConflictDoNothing().returning();
    if (row) {
      await audit(actor.id, "invite.created", "invite", row.id, groupId, { code });
      return row;
    }
  }
  throw new Error("Could not generate a unique invite code");
}

export async function revokeInvite(actor: Actor, inviteId: string) {
  const [row] = await db.select().from(inviteCodes).where(eq(inviteCodes.id, inviteId));
  if (!row) throw new TeamError("NOT_FOUND", "Код не найден");
  await assertTeachesGroup(actor, row.groupId);
  await db.update(inviteCodes).set({ revokedAt: new Date() }).where(and(eq(inviteCodes.id, inviteId), isNull(inviteCodes.revokedAt)));
  await audit(actor.id, "invite.revoked", "invite", inviteId, row.groupId, { code: row.code });
}

/* ───────── module schedule ───────── */

export async function groupSchedule(actor: Actor, groupId: string) {
  await assertTeachesGroup(actor, groupId);
  const mods = await db.select({ id: modules.id, order: modules.orderIdx, title: modules.title }).from(modules).orderBy(ascOrder(modules.orderIdx));
  const sch = await db.select().from(groupModuleSchedule).where(eq(groupModuleSchedule.groupId, groupId));
  return mods.map((m) => {
    const s = sch.find((x) => x.moduleId === m.id);
    return { ...m, opensAt: s?.opensAt ?? null, deadlineAt: s?.deadlineAt ?? null };
  });
}

export async function setSchedule(actor: Actor, groupId: string, moduleId: string, opensAt: Date | null, deadlineAt: Date | null) {
  await assertTeachesGroup(actor, groupId);
  if (opensAt && deadlineAt && deadlineAt <= opensAt) throw new TeamError("RULES", "Дедлайн должен быть позже открытия");
  await db
    .insert(groupModuleSchedule)
    .values({ groupId, moduleId, opensAt, deadlineAt })
    .onConflictDoUpdate({ target: [groupModuleSchedule.groupId, groupModuleSchedule.moduleId], set: { opensAt, deadlineAt } });
  await audit(actor.id, "schedule.set", "module", moduleId, groupId, { opensAt: opensAt?.toISOString() ?? null, deadlineAt: deadlineAt?.toISOString() ?? null });
}

/* ───────── gradebook (CSV) ───────── */

/** Excel-safe cell: neutralise formula injection (= + - @ tab CR) and quote. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * ТЗ grade structure: individual tasks 30% (computed from modules) + activity 20% + team 20% + project 30%
 * (the last three are set by the teacher; the export leaves those columns for them).
 */
export async function gradebookCsv(actor: Actor, groupId: string) {
  await assertTeachesGroup(actor, groupId);
  const mods = await db.select({ id: modules.id, order: modules.orderIdx, title: modules.title }).from(modules).orderBy(ascOrder(modules.orderIdx));
  const students = await groupStudents(actor, groupId);
  const results = await db.select().from(moduleResults).where(inArray(moduleResults.userId, students.length ? students.map((s) => s.id) : ["-"]));
  const points = await db.select().from(scoreEvents).where(inArray(scoreEvents.userId, students.length ? students.map((s) => s.id) : ["-"]));
  const header = ["Фамилия Имя", "Ник", "Email", ...mods.map((m) => `M${m.order}. ${m.title}`), "Среднее по модулям", "Индивидуальные задания (30%)", "Баллы преподавателя", "Рейтинг", "Активность (20%)", "Работа в команде (20%)", "Проект (30%)"];
  const rows = students.map((s) => {
    const best = mods.map((m) => results.find((r) => r.userId === s.id && r.moduleId === m.id)?.bestScore ?? null);
    const done = best.filter((b): b is number => b !== null);
    const avg = done.length ? Math.round((best.reduce<number>((a, b) => a + (b ?? 0), 0) / mods.length) * 10) / 10 : 0;
    const pts = points.filter((p) => p.userId === s.id).reduce((a, p) => a + p.points, 0);
    return [s.name, s.nickname, s.email, ...best.map((b) => b ?? ""), avg, Math.round(avg * 0.3 * 10) / 10, pts, s.rating, "", "", ""];
  });
  // BOM + semicolons: opens correctly in Russian-locale Excel
  return "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n");
}
