import "server-only";
import { eq, sql } from "drizzle-orm";
import { checkFile, formatSize, TEAM_QUOTA_BYTES } from "@/domain/files";
import { db } from "@/server/db";
import { attachments, messages, taskEvents, tasks } from "@/server/db/schema";
import { putBlob, readBlob } from "@/server/storage";
import { assertMember, groupOfTeam, writeTask } from "./board";
import { assertTeamAccess, audit, TeamError, type Actor } from "./teams";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Upload = { name: string; data: Buffer };

async function attach(tx: Tx, actor: Actor, teamId: string, owner: { taskId: string } | { messageId: string }, file: Upload) {
  const check = checkFile({ name: file.name, size: file.data.length, head: file.data.subarray(0, 512) });
  if (!check.ok) throw new TeamError("RULES", check.error);
  const [{ used }] = await tx.select({ used: sql<number>`coalesce(sum(${attachments.size}), 0)::int` }).from(attachments).where(eq(attachments.teamId, teamId));
  if (used + file.data.length > TEAM_QUOTA_BYTES) {
    throw new TeamError("RULES", `Файлы команды занимают ${formatSize(used)} из ${formatSize(TEAM_QUOTA_BYTES)} — удалите лишние`);
  }
  const [row] = await tx.insert(attachments).values({ teamId, ...owner, uploaderId: actor.id, fileName: check.name, mime: check.mime, size: file.data.length }).returning();
  await putBlob(tx, row.id, file.data);
  return row;
}

/** FR-09: a file on a task. Same rules as any other change to the task (membership, locks). */
export async function attachToTask(actor: Actor, taskId: string, file: Upload) {
  const { row, number } = await writeTask(actor, taskId, async (tx, task) => {
    const row = await attach(tx, actor, task.teamId, { taskId }, file); // the team row is locked → the quota holds under concurrency
    await tx.insert(taskEvents).values({ taskId, actorId: actor.id, action: "attached", meta: { file: row.fileName } });
    return { row, number: task.number };
  });
  await audit(actor.id, "file.attached", "task", taskId, await groupOfTeam(row.teamId), { number, file: row.fileName });
  return row;
}

/** FR-09: a chat message with a file; the text is optional. */
export async function postMessageWithFile(actor: Actor, teamId: string, body: string, file: Upload) {
  const text = body.trim();
  if (text.length > 2000) throw new TeamError("RULES", "Сообщение — до 2000 символов");
  await assertMember(actor, teamId);
  const row = await db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from teams where id = ${teamId} for update`);
    const [m] = await tx.insert(messages).values({ teamId, authorId: actor.id, body: text }).returning();
    return attach(tx, actor, teamId, { messageId: m.id }, file);
  });
  await audit(actor.id, "file.attached", "message", row.messageId, await groupOfTeam(teamId), { file: row.fileName });
  return row;
}

async function findFile(actor: Actor, fileId: string) {
  const [f] = await db.select().from(attachments).where(eq(attachments.id, fileId));
  if (!f) throw new TeamError("NOT_FOUND", "Файл не найден");
  await assertTeamAccess(actor, f.teamId); // FR-09: only those who may see the team
  return f;
}

export async function openFile(actor: Actor, fileId: string) {
  const f = await findFile(actor, fileId);
  const data = await readBlob(fileId);
  if (!data) throw new TeamError("NOT_FOUND", "Файл не найден");
  return { name: f.fileName, mime: f.mime, data };
}

/** The uploader removes their own file from a task. Chat files stay: the history is evidence (ТЗ 5.2). */
export async function removeFile(actor: Actor, fileId: string) {
  const f = await findFile(actor, fileId);
  if (!f.taskId) throw new TeamError("RULES", "Файлы из чата не удаляются");
  if (f.uploaderId !== actor.id) throw new TeamError("FORBIDDEN", "Удалить файл может тот, кто его прикрепил");
  const number = await writeTask(actor, f.taskId, async (tx, task) => {
    await tx.delete(attachments).where(eq(attachments.id, fileId));
    await tx.insert(taskEvents).values({ taskId: task.id, actorId: actor.id, action: "detached", meta: { file: f.fileName } });
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, task.id));
    return task.number;
  });
  await audit(actor.id, "file.detached", "task", f.taskId, await groupOfTeam(f.teamId), { number, file: f.fileName });
}
