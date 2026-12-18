import "server-only";
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { attachments, messages, taskComments, taskEvents, tasks, teamMembers, teams, user } from "@/server/db/schema";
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

const moscowDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow" }).format(d);

async function assertAssignee(tx: Tx, teamId: string, assigneeId: string | null) {
  if (!assigneeId) return;
  const [m] = await tx.select().from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, assigneeId)));
  if (!m) throw new TeamError("RULES", "Ответственный должен быть участником команды");
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type TaskRow = typeof tasks.$inferSelect;
export type TeamRow = typeof teams.$inferSelect;

/** Writing is for team members only; teachers read, lock and award points. */
export async function assertMember(actor: Actor, teamId: string) {
  const team = await assertTeamAccess(actor, teamId);
  if (actor.role !== "student") throw new TeamError("FORBIDDEN", "Менять доску могут только участники команды");
  return team;
}

const locked = (what: string, reason: string | null) => new TeamError("LOCKED", `Преподаватель заблокировал ${what}${reason ? `: ${reason}` : ""}`);

/** FR-14 / TC-08: refuses if the teacher froze this team. Takes the row lock, so a lock can't slip in mid-write. */
export async function assertTeamUnlocked(tx: Tx, teamId: string): Promise<TeamRow> {
  const [team] = await tx.select().from(teams).where(eq(teams.id, teamId)).for("update");
  if (!team) throw new TeamError("NOT_FOUND", "Команда не найдена");
  if (team.lockedAt) throw locked("изменения в команде", team.lockReason);
  return team;
}

/** Every change to the board: membership, then — in the write's own transaction — the team's and the task's locks. */
export async function writeBoard<T>(actor: Actor, teamId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  await assertMember(actor, teamId);
  return db.transaction(async (tx) => {
    await assertTeamUnlocked(tx, teamId);
    return fn(tx);
  });
}

export async function writeTask<T>(actor: Actor, taskId: string, fn: (tx: Tx, task: TaskRow) => Promise<T>): Promise<T> {
  const [found] = await db.select({ teamId: tasks.teamId }).from(tasks).where(eq(tasks.id, taskId));
  if (!found) throw new TeamError("NOT_FOUND", "Задача не найдена");
  return writeBoard(actor, found.teamId, async (tx) => {
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).for("update");
    if (!task) throw new TeamError("NOT_FOUND", "Задача не найдена");
    if (task.lockedAt) throw locked("эту задачу", task.lockReason);
    return fn(tx, task);
  });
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
      lockedAt: tasks.lockedAt,
      sprintId: tasks.sprintId,
      files: sql<number>`(select count(*)::int from ${attachments} where ${attachments.taskId} = ${tasks.id})`,
      updatedAt: tasks.updatedAt,
    })
    .from(tasks)
    .leftJoin(user, eq(user.id, tasks.assigneeId))
    .where(eq(tasks.teamId, teamId))
    .orderBy(asc(tasks.number));
}

export async function createTask(actor: Actor, teamId: string, raw: unknown) {
  const { task, groupId } = await writeBoard(actor, teamId, async (tx) => {
    const input = taskInput.parse(raw);
    // a new task can't be born overdue (the course runs on Moscow days); edits may keep an old date
    if (input.deadline && moscowDay(input.deadline) < moscowDay(new Date())) throw new TeamError("RULES", "Срок не может быть в прошлом");
    await assertAssignee(tx, teamId, input.assigneeId);
    const [{ seq, groupId }] = await tx.update(teams).set({ taskSeq: sql`${teams.taskSeq} + 1` }).where(eq(teams.id, teamId)).returning({ seq: teams.taskSeq, groupId: teams.groupId });
    const [t] = await tx.insert(tasks).values({ teamId, number: seq, ...input, createdBy: actor.id }).returning();
    await tx.insert(taskEvents).values({ taskId: t.id, actorId: actor.id, action: "created", toStatus: t.status, meta: { title: t.title } });
    return { task: t, groupId };
  });
  await audit(actor.id, "task.created", "task", task.id, groupId, { number: task.number, title: task.title });
  return task;
}

export async function moveTask(actor: Actor, taskId: string, to: TaskStatus) {
  if (!TASK_STATUSES.includes(to)) throw new TeamError("RULES", "Неизвестный статус");
  const { before, after } = await writeTask(actor, taskId, async (tx, task) => {
    if (task.status === to) return { before: task, after: task };
    await tx.insert(taskEvents).values({ taskId, actorId: actor.id, action: "moved", fromStatus: task.status, toStatus: to });
    const [updated] = await tx.update(tasks).set({ status: to, updatedAt: new Date() }).where(eq(tasks.id, taskId)).returning();
    return { before: task, after: updated };
  });
  if (before.status !== to) await audit(actor.id, "task.moved", "task", taskId, await groupOfTeam(after.teamId), { number: after.number, from: before.status, to });
  return after;
}

export async function updateTask(actor: Actor, taskId: string, raw: unknown) {
  const { task, changed } = await writeTask(actor, taskId, async (tx, task) => {
    const input = taskInput.parse(raw);
    await assertAssignee(tx, task.teamId, input.assigneeId);
    const changed: string[] = (["title", "description", "assigneeId"] as const).filter((k) => input[k] !== task[k]);
    if (String(input.deadline?.getTime() ?? "") !== String(task.deadline?.getTime() ?? "")) changed.push("deadline");
    if (!changed.length) return { task, changed };
    await tx.insert(taskEvents).values({ taskId, actorId: actor.id, action: changed.includes("assigneeId") ? "assigned" : "edited", meta: { fields: changed } });
    const [updated] = await tx.update(tasks).set({ ...input, updatedAt: new Date() }).where(eq(tasks.id, taskId)).returning();
    return { task: updated, changed };
  });
  if (changed.length) await audit(actor.id, "task.edited", "task", taskId, await groupOfTeam(task.teamId), { number: task.number, fields: changed });
  return task;
}

export async function groupOfTeam(teamId: string) {
  const [t] = await db.select({ groupId: teams.groupId }).from(teams).where(eq(teams.id, teamId));
  return t?.groupId ?? null;
}

export async function taskDetails(actor: Actor, taskId: string) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new TeamError("NOT_FOUND", "Задача не найдена");
  await assertTeamAccess(actor, task.teamId);
  // students go by nickname (that is what the team sees); a teacher by their name
  const events = (
    await db
      .select({ id: taskEvents.id, action: taskEvents.action, from: taskEvents.fromStatus, to: taskEvents.toStatus, meta: taskEvents.meta, at: taskEvents.createdAt, nickname: user.nickname, name: user.name, role: user.role })
      .from(taskEvents)
      .leftJoin(user, eq(user.id, taskEvents.actorId))
      .where(eq(taskEvents.taskId, taskId))
      .orderBy(desc(taskEvents.createdAt))
  ).map(({ nickname, name, role, ...e }) => ({ ...e, actor: role === "student" ? nickname : (name ?? nickname) }));
  const comments = await db
    .select({ id: taskComments.id, body: taskComments.body, at: taskComments.createdAt, author: user.nickname })
    .from(taskComments)
    .leftJoin(user, eq(user.id, taskComments.authorId))
    .where(eq(taskComments.taskId, taskId))
    .orderBy(asc(taskComments.createdAt));
  const files = await db
    .select({ id: attachments.id, name: attachments.fileName, size: attachments.size, uploaderId: attachments.uploaderId, uploader: user.nickname, at: attachments.createdAt })
    .from(attachments)
    .leftJoin(user, eq(user.id, attachments.uploaderId))
    .where(eq(attachments.taskId, taskId))
    .orderBy(asc(attachments.createdAt));
  return { task, events, comments, files };
}

export async function addComment(actor: Actor, taskId: string, body: string) {
  const text = body.trim();
  if (!text || text.length > 2000) throw new TeamError("RULES", "Комментарий — от 1 до 2000 символов");
  await writeTask(actor, taskId, async (tx) => {
    await tx.insert(taskComments).values({ taskId, authorId: actor.id, body: text });
    await tx.insert(taskEvents).values({ taskId, actorId: actor.id, action: "commented" });
  });
}

/* ───────── chat ───────── */

/** How much history one request returns: the newest messages. */
const CHAT_PAGE = 300;

export async function chatMessages(actor: Actor, teamId: string, after?: Date) {
  await assertTeamAccess(actor, teamId);
  const newest = await db
    .select({ id: messages.id, body: messages.body, at: messages.createdAt, authorId: messages.authorId, author: user.nickname })
    .from(messages)
    .leftJoin(user, eq(user.id, messages.authorId))
    .where(after ? and(eq(messages.teamId, teamId), gt(messages.createdAt, after)) : eq(messages.teamId, teamId))
    .orderBy(desc(messages.createdAt))
    .limit(CHAT_PAGE);
  const ids = newest.map((m) => m.id);
  const files = ids.length
    ? await db.select({ id: attachments.id, messageId: attachments.messageId, name: attachments.fileName, size: attachments.size }).from(attachments).where(inArray(attachments.messageId, ids))
    : [];
  return newest.reverse().map((m) => ({ ...m, files: files.filter((f) => f.messageId === m.id).map(({ id, name, size }) => ({ id, name, size })) }));
}

export async function postMessage(actor: Actor, teamId: string, body: string) {
  const text = body.trim();
  if (!text || text.length > 2000) throw new TeamError("RULES", "Сообщение — от 1 до 2000 символов");
  await assertMember(actor, teamId);
  const [m] = await db.insert(messages).values({ teamId, authorId: actor.id, body: text }).returning();
  return m;
}
