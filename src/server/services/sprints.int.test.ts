/**
 * FR-13 on a real Postgres: a sprint is planned, started and closed with the results of its ceremonies;
 * the rules hold on the server (one open sprint, members only, the teacher's lock, closed = frozen).
 * Own group, teacher and students, removed afterwards.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { auditLog, courses, enrollments, groups, groupTeachers, sprints, tasks, teamMembers, teams, user } from "@/server/db/schema";
import { createTask, moveTask, taskDetails } from "./board";
import { setTaskLock, setTeamLock } from "./locks";
import { cancelSprint, closeSprint, createSprint, listSprints, saveCeremonies, savePlanning, setSprintTask, startSprint } from "./sprints";
import type { Actor } from "./teams";

const run = randomUUID().slice(0, 8);
const ids: string[] = [];
const teacher: Actor = { id: `sp-t-${run}`, role: "teacher" };
const st = (i: number): Actor => ({ id: `sp-s${i}-${run}`, role: "student" });
let groupId = "";
/** team A: s1 (leader), s2, s3 · team B: s4, s5 */
let teamA = "";
let teamB = "";

const plan = (over: Record<string, unknown> = {}) => ({ name: "Спринт 1", goal: "Прототип анкеты", startsAt: "2026-12-01", endsAt: "2026-12-14", planningNotes: "Берём три задачи.", ...over });
const review = { reviewNotes: "Показали прототип преподавателю, приняли две задачи из трёх.", retroWell: "Ежедневные созвоны", retroImprove: "Оценки занижены", retroActions: "Резерв 20% времени" };

async function mkUser(id: string, role: "student" | "teacher") {
  await db.insert(user).values({ id, name: `Имя ${id}`, email: `${id}@test.local`, emailVerified: true, role, nickname: id });
  ids.push(id);
}
async function mkTeam(name: string, members: number[]) {
  const [t] = await db.insert(teams).values({ groupId, name, status: "active", leaderId: st(members[0]).id }).returning();
  await db.insert(teamMembers).values(members.map((i) => ({ teamId: t.id, userId: st(i).id })));
  return t.id;
}

beforeAll(async () => {
  const [c] = await db.select().from(courses).limit(1);
  const [g] = await db.insert(groups).values({ courseId: c.id, name: `sprint-${run}` }).returning();
  groupId = g.id;
  await mkUser(teacher.id, "teacher");
  await db.insert(groupTeachers).values({ groupId, teacherId: teacher.id });
  for (let i = 1; i <= 5; i++) {
    await mkUser(st(i).id, "student");
    await db.insert(enrollments).values({ userId: st(i).id, groupId });
  }
  teamA = await mkTeam("Спринтеры", [1, 2, 3]);
  teamB = await mkTeam("Соседи", [4, 5]);
});

afterAll(async () => {
  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table task_events disable trigger task_events_append_only`);
    await tx.execute(sql`alter table audit_log disable trigger audit_log_append_only`);
    await tx.execute(sql`delete from audit_log where group_id = ${groupId}`);
    await tx.delete(teams).where(eq(teams.groupId, groupId));
    await tx.delete(user).where(inArray(user.id, ids));
    await tx.delete(groups).where(eq(groups.id, groupId));
    await tx.execute(sql`alter table task_events enable trigger task_events_append_only`);
    await tx.execute(sql`alter table audit_log enable trigger audit_log_append_only`);
  });
});

describe("FR-13: a sprint from planning to retrospective", () => {
  it("plans, starts and closes a sprint; the ceremonies' results are kept", async () => {
    const [a, b, c] = [await createTask(st(1), teamA, { title: "Анкета" }), await createTask(st(1), teamA, { title: "Интервью" }), await createTask(st(2), teamA, { title: "Отчёт" })];
    const s = await createSprint(st(1), teamA, plan({ scrumMasterId: st(2).id }), [a.id, b.id, c.id]);
    expect(s).toMatchObject({ number: 1, status: "planning", scrumMasterId: st(2).id, planningNotes: "Берём три задачи." });
    expect((await taskDetails(st(1), a.id)).events.map((e) => e.action)).toContain("planned");

    await expect(closeSprint(st(1), s.id, review)).rejects.toMatchObject({ code: "RULES" }); // not started yet
    await startSprint(st(2), s.id);
    await moveTask(st(1), a.id, "done");
    await moveTask(st(2), b.id, "done");
    await moveTask(st(3), c.id, "in_progress");

    await saveCeremonies(st(3), s.id, { reviewNotes: "черновик" });
    await expect(closeSprint(st(1), s.id, { reviewNotes: "ок" })).rejects.toThrow(/обзора/); // the review and retro are required
    const closed = await closeSprint(st(1), s.id, review);
    expect(closed).toMatchObject({ status: "closed", committed: 3, completed: 2, ...review });

    // done tasks stay with the sprint, the unfinished one goes back to the pool with a reason in its history
    const after = await db.select({ id: tasks.id, sprintId: tasks.sprintId }).from(tasks).where(inArray(tasks.id, [a.id, b.id, c.id]));
    expect(after.find((t) => t.id === c.id)?.sprintId).toBeNull();
    expect(after.filter((t) => t.sprintId === s.id)).toHaveLength(2);
    expect((await taskDetails(st(1), c.id)).events[0]).toMatchObject({ action: "unplanned", meta: { sprint: 1, carried: true } });

    // a closed sprint is frozen
    await expect(saveCeremonies(st(1), s.id, review)).rejects.toThrow(/завершён/);
    await expect(savePlanning(st(1), s.id, plan({ name: "Другое" }))).rejects.toThrow(/завершён/);

    const journal = await db.select({ action: auditLog.action }).from(auditLog).where(eq(auditLog.entityId, s.id));
    expect(journal.map((j) => j.action).sort()).toEqual(["sprint.closed", "sprint.created", "sprint.started"]);
  });

  it("one open sprint per team; numbering continues; an empty sprint can't start; planning can be cancelled", async () => {
    const s2 = await createSprint(st(1), teamA, plan({ name: "Спринт 2" }));
    expect(s2.number).toBe(2);
    await expect(createSprint(st(2), teamA, plan({ name: "Ещё один" }))).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(startSprint(st(1), s2.id)).rejects.toThrow(/хотя бы одну задачу/);

    const t = await createTask(st(1), teamA, { title: "Для отмены" });
    await setSprintTask(st(1), s2.id, t.id, true);
    await cancelSprint(st(1), s2.id);
    expect(await db.select().from(sprints).where(eq(sprints.id, s2.id))).toHaveLength(0);
    const [back] = await db.select({ sprintId: tasks.sprintId }).from(tasks).where(eq(tasks.id, t.id));
    expect(back.sprintId).toBeNull();
  });

  it("refuses bad plans: dates, a Scrum Master from outside, a done task, a task of another team", async () => {
    await expect(createSprint(st(1), teamA, plan({ endsAt: "2026-11-01" }))).rejects.toThrow();
    await expect(createSprint(st(1), teamA, plan({ scrumMasterId: st(4).id }))).rejects.toThrow(/Scrum Master/);
    const done = await createTask(st(1), teamA, { title: "Уже сделано" });
    await moveTask(st(1), done.id, "done");
    await expect(createSprint(st(1), teamA, plan(), [done.id])).rejects.toThrow(/уже сделана/);
    const foreign = await createTask(st(4), teamB, { title: "Чужая" });
    await expect(createSprint(st(1), teamA, plan(), [foreign.id])).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await listSprints(st(1), teamA)).filter((s) => s.status !== "closed")).toHaveLength(0); // nothing half-made
  });

  it("TC-06: other teams and teachers don't write; teachers of the group read", async () => {
    await expect(createSprint(st(4), teamA, plan())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listSprints(st(4), teamA)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createSprint(teacher, teamA, plan())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await listSprints(teacher, teamA)).not.toHaveLength(0);
  });

  it("FR-14: the teacher's lock stops sprint changes too", async () => {
    const t = await createTask(st(1), teamA, { title: "Под замком" });
    const s = await createSprint(st(1), teamA, plan({ name: "Спринт под замком" }), [t.id]);
    await setTeamLock(teacher, teamA, true, "проверка спринта");
    await expect(startSprint(st(1), s.id)).rejects.toMatchObject({ code: "LOCKED" });
    await expect(savePlanning(st(1), s.id, plan())).rejects.toMatchObject({ code: "LOCKED" });
    await expect(createSprint(st(1), teamA, plan())).rejects.toMatchObject({ code: "LOCKED" });
    await setTeamLock(teacher, teamA, false);

    await setTaskLock(teacher, t.id, true, "принято");
    await expect(setSprintTask(st(1), s.id, t.id, false)).rejects.toMatchObject({ code: "LOCKED" });
    await setTaskLock(teacher, t.id, false);
    await startSprint(st(1), s.id);
    expect((await listSprints(st(1), teamA))[0]).toMatchObject({ id: s.id, status: "active" });
  });
});
