import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { ceremoniesInput, closeProblems, planningInput, startProblems } from "@/domain/sprint";
import { db } from "@/server/db";
import { sprints, taskEvents, tasks, teamMembers, user } from "@/server/db/schema";
import { groupOfTeam, writeBoard } from "./board";
import { assertTeamAccess, audit, TeamError, type Actor } from "./teams";

/**
 * FR-13: sprints and the results of Scrum ceremonies. A team plans a sprint (goal, dates, Scrum Master,
 * the tasks it commits to, planning notes), starts it, and closes it with a review and a retrospective.
 * Every write goes through `writeBoard`: members only, and nothing while the teacher has locked the team.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type SprintRow = typeof sprints.$inferSelect;

const taskIds = z.array(z.uuid()).max(60).default([]);

export async function listSprints(actor: Actor, teamId: string) {
  await assertTeamAccess(actor, teamId);
  const rows = await db
    .select({ sprint: sprints, scrumMaster: user.nickname })
    .from(sprints)
    .leftJoin(user, eq(user.id, sprints.scrumMasterId))
    .where(eq(sprints.teamId, teamId))
    .orderBy(desc(sprints.number));
  return rows.map((r) => ({ ...r.sprint, scrumMaster: r.scrumMaster }));
}

/** For a client component: dates as ISO strings, only what the page shows. */
export function sprintsForClient(rows: Awaited<ReturnType<typeof listSprints>>) {
  return rows.map(({ id, number, name, goal, status, startsAt, endsAt, scrumMasterId, scrumMaster, planningNotes, reviewNotes, retroWell, retroImprove, retroActions, committed, completed }) => ({
    id,
    number,
    name,
    goal,
    status,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    scrumMasterId,
    scrumMaster,
    planningNotes,
    reviewNotes,
    retroWell,
    retroImprove,
    retroActions,
    committed,
    completed,
  }));
}

async function assertScrumMaster(tx: Tx, teamId: string, userId: string | null) {
  if (!userId) return;
  const [m] = await tx.select().from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId)));
  if (!m) throw new TeamError("RULES", "Scrum Master должен быть участником команды");
}

/** A change to a sprint that isn't closed: membership, the team lock, then the sprint's own row lock. */
async function writeSprint<T>(actor: Actor, sprintId: string, fn: (tx: Tx, sprint: SprintRow) => Promise<T>): Promise<T> {
  const [found] = await db.select({ teamId: sprints.teamId }).from(sprints).where(eq(sprints.id, sprintId));
  if (!found) throw new TeamError("NOT_FOUND", "Спринт не найден");
  return writeBoard(actor, found.teamId, async (tx) => {
    const [sprint] = await tx.select().from(sprints).where(eq(sprints.id, sprintId)).for("update");
    if (!sprint) throw new TeamError("NOT_FOUND", "Спринт не найден");
    if (sprint.status === "closed") throw new TeamError("RULES", "Спринт завершён — его итоги больше не меняются");
    return fn(tx, sprint);
  });
}

/** Put tasks into the sprint (`on`) or take them out, each move in the task's own history. */
async function planTasks(tx: Tx, actor: Actor, sprint: SprintRow, ids: string[], on: boolean) {
  if (!ids.length) return;
  const rows = await tx.select().from(tasks).where(and(eq(tasks.teamId, sprint.teamId), inArray(tasks.id, ids))).for("update");
  if (rows.length !== new Set(ids).size) throw new TeamError("NOT_FOUND", "Задача не найдена в этой команде");
  for (const t of rows) {
    if (t.lockedAt) throw new TeamError("LOCKED", `Преподаватель заблокировал задачу #${t.number}`);
    if (on && t.status === "done") throw new TeamError("RULES", `Задача #${t.number} уже сделана — в спринт берут то, что предстоит сделать`);
    // a task in another sprint can only be in a closed one (one open sprint per team): reopened work is re-planned
    if (!on && t.sprintId !== sprint.id) throw new TeamError("RULES", `Задачи #${t.number} нет в этом спринте`);
  }
  const moving = rows.filter((t) => (on ? t.sprintId !== sprint.id : true));
  if (!moving.length) return;
  await tx
    .update(tasks)
    .set({ sprintId: on ? sprint.id : null, updatedAt: new Date() })
    .where(inArray(tasks.id, moving.map((t) => t.id)));
  await tx.insert(taskEvents).values(moving.map((t) => ({ taskId: t.id, actorId: actor.id, action: on ? "planned" : "unplanned", meta: { sprint: sprint.number } })));
}

export async function createSprint(actor: Actor, teamId: string, raw: unknown, rawTaskIds: unknown = []) {
  const input = planningInput.parse(raw);
  const ids = taskIds.parse(rawTaskIds);
  const sprint = await writeBoard(actor, teamId, async (tx) => {
    await assertScrumMaster(tx, teamId, input.scrumMasterId);
    const [open] = await tx.select({ number: sprints.number }).from(sprints).where(and(eq(sprints.teamId, teamId), ne(sprints.status, "closed")));
    if (open) throw new TeamError("CONFLICT", `Спринт ${open.number} ещё не завершён — сначала закройте его`);
    const [{ last }] = await tx.select({ last: sql<number>`coalesce(max(${sprints.number}), 0)::int` }).from(sprints).where(eq(sprints.teamId, teamId));
    const [s] = await tx.insert(sprints).values({ teamId, number: last + 1, ...input, createdBy: actor.id }).returning();
    await planTasks(tx, actor, s, ids, true);
    return s;
  });
  await audit(actor.id, "sprint.created", "sprint", sprint.id, await groupOfTeam(teamId), { number: sprint.number, name: sprint.name, tasks: ids.length });
  return sprint;
}

/** Planning can be corrected while the sprint runs (a goal sharpened, the end moved), not after it closes. */
export async function savePlanning(actor: Actor, sprintId: string, raw: unknown) {
  const input = planningInput.parse(raw);
  return writeSprint(actor, sprintId, async (tx, sprint) => {
    await assertScrumMaster(tx, sprint.teamId, input.scrumMasterId);
    const [s] = await tx.update(sprints).set(input).where(eq(sprints.id, sprintId)).returning();
    return s;
  });
}

export async function setSprintTask(actor: Actor, sprintId: string, taskId: string, on: boolean) {
  const id = z.uuid().parse(taskId);
  await writeSprint(actor, sprintId, (tx, sprint) => planTasks(tx, actor, sprint, [id], on));
}

export async function startSprint(actor: Actor, sprintId: string) {
  const sprint = await writeSprint(actor, sprintId, async (tx, s) => {
    if (s.status !== "planning") throw new TeamError("RULES", "Спринт уже идёт");
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(tasks).where(eq(tasks.sprintId, sprintId));
    const problems = startProblems(n);
    if (problems.length) throw new TeamError("RULES", problems.join(". "));
    const [updated] = await tx.update(sprints).set({ status: "active", startedAt: new Date() }).where(eq(sprints.id, sprintId)).returning();
    return updated;
  });
  await audit(actor.id, "sprint.started", "sprint", sprintId, await groupOfTeam(sprint.teamId), { number: sprint.number });
  return sprint;
}

/** Review and retrospective drafts: saved as the team goes, checked only when the sprint closes. */
export async function saveCeremonies(actor: Actor, sprintId: string, raw: unknown) {
  const input = ceremoniesInput.parse(raw);
  return writeSprint(actor, sprintId, async (tx, s) => {
    if (s.status !== "active") throw new TeamError("RULES", "Обзор и ретроспектива — после старта спринта");
    const [updated] = await tx.update(sprints).set(input).where(eq(sprints.id, sprintId)).returning();
    return updated;
  });
}

/**
 * Sprint review + retrospective, then the sprint is closed for good: what was committed and done is
 * recorded, done tasks stay with the sprint, unfinished ones go back to the backlog pool for the next one.
 */
export async function closeSprint(actor: Actor, sprintId: string, raw: unknown) {
  const input = ceremoniesInput.parse(raw);
  const problems = closeProblems(input);
  if (problems.length) throw new TeamError("RULES", problems.join(". "));
  const sprint = await writeSprint(actor, sprintId, async (tx, s) => {
    if (s.status !== "active") throw new TeamError("RULES", "Завершить можно только идущий спринт");
    const planned = await tx.select({ id: tasks.id, status: tasks.status }).from(tasks).where(eq(tasks.sprintId, sprintId)).for("update");
    const unfinished = planned.filter((t) => t.status !== "done").map((t) => t.id);
    if (unfinished.length) {
      await tx.update(tasks).set({ sprintId: null, updatedAt: new Date() }).where(inArray(tasks.id, unfinished));
      await tx.insert(taskEvents).values(unfinished.map((taskId) => ({ taskId, actorId: actor.id, action: "unplanned", meta: { sprint: s.number, carried: true } })));
    }
    const [updated] = await tx
      .update(sprints)
      .set({ ...input, status: "closed", closedAt: new Date(), committed: planned.length, completed: planned.length - unfinished.length })
      .where(eq(sprints.id, sprintId))
      .returning();
    return updated;
  });
  await audit(actor.id, "sprint.closed", "sprint", sprintId, await groupOfTeam(sprint.teamId), { number: sprint.number, committed: sprint.committed, completed: sprint.completed });
  return sprint;
}

/** A sprint still in planning can be dropped; its tasks return to the pool. */
export async function cancelSprint(actor: Actor, sprintId: string) {
  const sprint = await writeSprint(actor, sprintId, async (tx, s) => {
    if (s.status !== "planning") throw new TeamError("RULES", "Начатый спринт не отменяют — его завершают с обзором и ретроспективой");
    const planned = await tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.sprintId, sprintId));
    await planTasks(tx, actor, s, planned.map((t) => t.id), false);
    await tx.delete(sprints).where(eq(sprints.id, sprintId));
    return s;
  });
  await audit(actor.id, "sprint.cancelled", "sprint", sprintId, await groupOfTeam(sprint.teamId), { number: sprint.number });
}
