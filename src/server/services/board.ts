import "server-only";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { messages, taskComments, taskEvents, tasks, teamMembers, teams, user } from "@/server/db/schema";
import { assertTeamAccess, audit, TeamError, type Actor } from "./teams";

export const TASK_STATUSES = ["backlog", "todo", "in_progress", "review", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const STATUS_LABEL: Record<TaskStatus, string> = { backlog: "Backlog", todo: "To Do", in_progress: "In Progress", review: "Review", done: "Done" };

export const taskInput = z.object({
  title: z.string().trim().min(3, { error: "Название — минимум 3 символа" }).max(120),
  description: z.string().trim().max(4000).default(""),
  assigneeId: z.string().min(1).nullable().default(null),
  deadline: z.coerce.date().nullable().default(null),
});

async function assertAssignee(teamId: string, assigneeId: string | null) {
  if (!assigneeId) return;
  const [m] = await db.select().from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, assigneeId)));
  if (!m) throw new TeamError("RULES", "Ответственный должен быть участником команды");
}

/** Board writes are for team members only; teachers read (and may lock in v1.1). */
async function assertMember(actor: Actor, teamId: string) {
  const team = await assertTeamAccess(actor, teamId);
  if (actor.role !== "student") throw new TeamError("FORBIDDEN", "Менять доску могут только участники команды");
  return team;
}

export async function listBoard(actor: Actor, teamId: string) {
  await assertTeamAccess(actor, teamId);
  return db
    .select({
      id: tasks.id,
      number: tasks.number,
      title: tasks.title,
      description: tasks.description,
      status: tasks.status,
      deadline: tasks.deadline,
      assigneeId: tasks.assigneeId,
      assignee: user.nickname,
      updatedAt: tasks.updatedAt,
    })
    .from(tasks)
    .leftJoin(user, eq(user.id, tasks.assigneeId))
    .where(eq(tasks.teamId, teamId))
    .orderBy(asc(tasks.number));
}

export async function createTask(actor: Actor, teamId: string, raw: unknown) {
  const team = await assertMember(actor, teamId);
  const input = taskInput.parse(raw);
  await assertAssignee(teamId, input.assigneeId);
  const task = await db.transaction(async (tx) => {
    const [{ seq }] = await tx.update(teams).set({ taskSeq: sql`${teams.taskSeq} + 1` }).where(eq(teams.id, teamId)).returning({ seq: teams.taskSeq });
    const [t] = await tx.insert(tasks).values({ teamId, number: seq, ...input, createdBy: actor.id }).returning();
    await tx.insert(taskEvents).values({ taskId: t.id, actorId: actor.id, action: "created", toStatus: t.status, meta: { title: t.title } });
    return t;
  });
  await audit(actor.id, "task.created", "task", task.id, team.groupId, { number: task.number, title: task.title });
  return task;
}

export async function moveTask(actor: Actor, taskId: string, to: TaskStatus) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new TeamError("NOT_FOUND", "Задача не найдена");
  const team = await assertMember(actor, task.teamId);
  if (!TASK_STATUSES.includes(to)) throw new TeamError("RULES", "Неизвестный статус");
  if (task.status === to) return task;
  const [updated] = await db.transaction(async (tx) => {
    await tx.insert(taskEvents).values({ taskId, actorId: actor.id, action: "moved", fromStatus: task.status, toStatus: to });
    return tx.update(tasks).set({ status: to, updatedAt: new Date() }).where(eq(tasks.id, taskId)).returning();
  });
  await audit(actor.id, "task.moved", "task", taskId, team.groupId, { number: task.number, from: task.status, to });
  return updated;
}

export async function updateTask(actor: Actor, taskId: string, raw: unknown) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new TeamError("NOT_FOUND", "Задача не найдена");
  const team = await assertMember(actor, task.teamId);
  const input = taskInput.parse(raw);
  await assertAssignee(task.teamId, input.assigneeId);
  const changed = (["title", "description", "assigneeId"] as const).filter((k) => input[k] !== task[k]);
  if (String(input.deadline?.getTime() ?? "") !== String(task.deadline?.getTime() ?? "")) (changed as string[]).push("deadline");
  if (!changed.length) return task;
  const [updated] = await db.transaction(async (tx) => {
    await tx.insert(taskEvents).values({ taskId, actorId: actor.id, action: changed.includes("assigneeId") ? "assigned" : "edited", meta: { fields: changed } });
    return tx.update(tasks).set({ ...input, updatedAt: new Date() }).where(eq(tasks.id, taskId)).returning();
  });
  await audit(actor.id, "task.edited", "task", taskId, team.groupId, { number: task.number, fields: changed });
  return updated;
}

export async function taskDetails(actor: Actor, taskId: string) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new TeamError("NOT_FOUND", "Задача не найдена");
  await assertTeamAccess(actor, task.teamId);
  const events = await db
    .select({ id: taskEvents.id, action: taskEvents.action, from: taskEvents.fromStatus, to: taskEvents.toStatus, meta: taskEvents.meta, at: taskEvents.createdAt, actor: user.nickname })
    .from(taskEvents)
    .leftJoin(user, eq(user.id, taskEvents.actorId))
    .where(eq(taskEvents.taskId, taskId))
    .orderBy(desc(taskEvents.createdAt));
  const comments = await db
    .select({ id: taskComments.id, body: taskComments.body, at: taskComments.createdAt, author: user.nickname })
    .from(taskComments)
    .leftJoin(user, eq(user.id, taskComments.authorId))
    .where(eq(taskComments.taskId, taskId))
    .orderBy(asc(taskComments.createdAt));
  return { task, events, comments };
}

export async function addComment(actor: Actor, taskId: string, body: string) {
  const text = body.trim();
  if (!text || text.length > 2000) throw new TeamError("RULES", "Комментарий — от 1 до 2000 символов");
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new TeamError("NOT_FOUND", "Задача не найдена");
  await assertMember(actor, task.teamId);
  await db.transaction(async (tx) => {
    await tx.insert(taskComments).values({ taskId, authorId: actor.id, body: text });
    await tx.insert(taskEvents).values({ taskId, actorId: actor.id, action: "commented" });
  });
}

/* ───────── chat ───────── */

export async function chatMessages(actor: Actor, teamId: string, after?: Date) {
  await assertTeamAccess(actor, teamId);
  return db
    .select({ id: messages.id, body: messages.body, at: messages.createdAt, authorId: messages.authorId, author: user.nickname })
    .from(messages)
    .leftJoin(user, eq(user.id, messages.authorId))
    .where(after ? and(eq(messages.teamId, teamId), gt(messages.createdAt, after)) : eq(messages.teamId, teamId))
    .orderBy(asc(messages.createdAt))
    .limit(300);
}

export async function postMessage(actor: Actor, teamId: string, body: string) {
  const text = body.trim();
  if (!text || text.length > 2000) throw new TeamError("RULES", "Сообщение — от 1 до 2000 символов");
  await assertMember(actor, teamId);
  const [m] = await db.insert(messages).values({ teamId, authorId: actor.id, body: text }).returning();
  return m;
}
