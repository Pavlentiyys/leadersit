import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { taskEvents, tasks, teams } from "@/server/db/schema";
import { assertTeamAccess, audit, TeamError, type Actor } from "./teams";

/**
 * FR-14 / TC-08: the teacher freezes a whole team (board, task cards, membership) or one task.
 * The refusal happens in the write path itself — see `assertTeamUnlocked` and `writeTask` in
 * board.ts, and `membershipLocked` in teams.ts. The chat stays open: the team must be able to ask why.
 */
function assertTeacher(actor: Actor) {
  if (actor.role === "student") throw new TeamError("FORBIDDEN", "Блокирует и снимает блокировку только преподаватель");
}

const lockFields = (actor: Actor, on: boolean, reason: string) =>
  on ? { lockedAt: new Date(), lockedBy: actor.id, lockReason: reason.trim().slice(0, 200) || null } : { lockedAt: null, lockedBy: null, lockReason: null };

export async function setTeamLock(actor: Actor, teamId: string, on: boolean, reason = "") {
  assertTeacher(actor);
  const team = await assertTeamAccess(actor, teamId);
  if (!!team.lockedAt === on) return;
  await db.update(teams).set(lockFields(actor, on, reason)).where(eq(teams.id, teamId));
  await audit(actor.id, on ? "team.locked" : "team.unlocked", "team", teamId, team.groupId, { team: team.name });
}

export async function setTaskLock(actor: Actor, taskId: string, on: boolean, reason = "") {
  assertTeacher(actor);
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new TeamError("NOT_FOUND", "Задача не найдена");
  const team = await assertTeamAccess(actor, task.teamId);
  if (!!task.lockedAt === on) return;
  await db.transaction(async (tx) => {
    await tx.update(tasks).set(lockFields(actor, on, reason)).where(eq(tasks.id, taskId));
    await tx.insert(taskEvents).values({ taskId, actorId: actor.id, action: on ? "locked" : "unlocked" });
  });
  await audit(actor.id, on ? "task.locked" : "task.unlocked", "task", taskId, team.groupId, { number: task.number });
}
