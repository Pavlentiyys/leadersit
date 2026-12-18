/**
 * ТЗ test cases on a real Postgres: TC-02, TC-03, TC-04, TC-05, TC-06, TC-07, TC-09.
 * Each run creates its own group, teacher and students and removes them afterwards.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { courses, enrollments, groups, groupTeachers, scoreEvents, taskEvents, teamJoinRequests, teamMembers, teams, user } from "@/server/db/schema";
import { chatMessages, createTask, moveTask, postMessage, taskDetails } from "./board";
import { addPoints } from "./teacher";
import { createTeam, decideRequest, joinTeam, leaveTeam, requestToJoin, teamCheck, TeamError, withdrawRequest, type Actor } from "./teams";

const run = randomUUID().slice(0, 8);
const ids: string[] = [];
let groupId = "";
const teacher: Actor = { id: `t-${run}`, role: "teacher" };
const otherTeacher: Actor = { id: `t2-${run}`, role: "teacher" };
const st = (i: number): Actor => ({ id: `s${i}-${run}`, role: "student" });

async function mkUser(id: string, role: "student" | "teacher") {
  await db.insert(user).values({ id, name: id, email: `${id}@test.local`, emailVerified: true, role, nickname: id });
  ids.push(id);
}
async function setRating(a: Actor, points: number) {
  // ratings come from teacher points here (no module results for fresh users)
  await db.insert(scoreEvents).values({ userId: a.id, points, reason: "setup", actorId: teacher.id });
}

beforeAll(async () => {
  const [c] = await db.select().from(courses).limit(1);
  const [g] = await db.insert(groups).values({ courseId: c.id, name: `test-${run}` }).returning();
  groupId = g.id;
  await mkUser(teacher.id, "teacher");
  await mkUser(otherTeacher.id, "teacher");
  await db.insert(groupTeachers).values({ groupId, teacherId: teacher.id });
  for (let i = 1; i <= 13; i++) {
    await mkUser(st(i).id, "student");
    await db.insert(enrollments).values({ userId: st(i).id, groupId });
  }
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

describe("ТЗ test cases", () => {
  it("TC-02: a team of two students is not confirmed", async () => {
    await setRating(st(1), 80);
    await setRating(st(2), 80);
    const t = await createTeam(st(1), "Двое");
    const req = await requestToJoin(st(2), t.id);
    const r = await decideRequest(st(1), req.id, true);
    expect(r.status).toBe("forming");
    expect(r.check.reasons.join()).toMatch(/минимум 3/);
  });

  it("TC-03: four students averaging 49 are refused, with the calculation explained", async () => {
    for (const i of [3, 4, 5, 6]) await setRating(st(i), 49);
    const t = await createTeam(st(3), "Почти");
    for (const i of [4, 5, 6]) await decideRequest(st(3), (await requestToJoin(st(i), t.id)).id, true);
    const check = await teamCheck(t.id);
    expect(check.ok).toBe(false);
    expect(check.reasons.join()).toMatch(/49 ниже порога 50/);
    const [row] = await db.select().from(teams).where(eq(teams.id, t.id));
    expect(row.status).toBe("forming");
  });

  let team4 = "";
  it("TC-04: four students averaging 60 form an active team", async () => {
    for (const [i, p] of [[7, 50], [8, 60], [9, 70]] as const) await setRating(st(i), p);
    await setRating(st(2), -20); // st(2) is at 80 → 60
    // st(2) is already in «Двое»; use st(7..9) + a fresh team led by st(7)
    const t = await createTeam(st(7), "Котострой");
    team4 = t.id;
    await decideRequest(st(7), (await requestToJoin(st(8), t.id)).id, true);
    const last = await decideRequest(teacher, (await requestToJoin(st(9), t.id)).id, true); // teacher can approve too
    expect(last.status).toBe("active");
    expect(last.check.average).toBe(60);
  });

  it("TC-05: moving a task to Review updates its status and history", async () => {
    const task = await createTask(st(7), team4, { title: "Сверстать карту", assigneeId: st(8).id });
    await moveTask(st(8), task.id, "review");
    const d = await taskDetails(st(9), task.id);
    expect(d.task.status).toBe("review");
    expect(d.events.map((e) => e.action)).toEqual(["moved", "created"]);
    expect(d.events[0]).toMatchObject({ from: "backlog", to: "review", actor: st(8).id });
    await expect(db.update(taskEvents).set({ action: "x" }).where(eq(taskEvents.taskId, task.id))).rejects.toThrow(); // history is append-only
  });

  it("TC-06: a student cannot open another team's chat", async () => {
    await postMessage(st(7), team4, "Привет, команда!");
    await expect(chatMessages(st(1), team4)).rejects.toBeInstanceOf(TeamError);
    await expect(postMessage(st(1), team4, "я не отсюда")).rejects.toBeInstanceOf(TeamError);
  });

  it("TC-07: the group's teacher reads any team's chat; another teacher cannot", async () => {
    const msgs = await chatMessages(teacher, team4);
    expect(msgs.map((m) => m.body)).toContain("Привет, команда!");
    await expect(chatMessages(otherTeacher, team4)).rejects.toBeInstanceOf(TeamError);
  });

  it("TC-09: teacher points recalculate the rating and are stored as an event", async () => {
    const r = await addPoints(teacher, st(9).id, 10, "Хорошо вёл ретро");
    expect(r.rating).toBe(80);
    expect(r.event).toMatchObject({ points: 10, reason: "Хорошо вёл ретро", actorId: teacher.id });
    await expect(addPoints(otherTeacher, st(9).id, 10, "чужая группа")).rejects.toBeInstanceOf(TeamError);
  });

  it("one team per student; only the leader or a teacher decides requests", async () => {
    await expect(createTeam(st(8), "Ещё одна")).rejects.toMatchObject({ code: "CONFLICT" });
    const req = await requestToJoin(st(4), team4).catch((e) => e);
    expect(req).toBeInstanceOf(TeamError); // st(4) is already in «Почти»
  });
});

describe("team lobby: what testers ran into", () => {
  it("team names are unique in a group regardless of case", async () => {
    await createTeam(st(10), "Регистр");
    await expect(createTeam(st(11), "регИСТР")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("a request can be withdrawn before the leader answers", async () => {
    const [t] = await db.select().from(teams).where(eq(teams.name, "Регистр"));
    await requestToJoin(st(11), t.id);
    await withdrawRequest(st(11), t.id);
    const [r] = await db.select().from(teamJoinRequests).where(eq(teamJoinRequests.userId, st(11).id));
    expect(r.status).toBe("withdrawn");
  });

  it("the last one out of a team with no work disbands it", async () => {
    const [t] = await db.select().from(teams).where(eq(teams.name, "Регистр"));
    await leaveTeam(st(10));
    expect(await db.select().from(teams).where(eq(teams.id, t.id))).toHaveLength(0);
  });

  it("a team that kept its board stays, and the first one back leads it", async () => {
    const t = await createTeam(st(12), "С задачами");
    await createTask(st(12), t.id, { title: "Сохранить работу" });
    await leaveTeam(st(12));
    const [kept] = await db.select().from(teams).where(eq(teams.id, t.id));
    expect(kept.leaderId).toBeNull();
    await joinTeam(st(13), t.id); // nobody to approve: joins at once
    const [after] = await db.select().from(teams).where(eq(teams.id, t.id));
    expect(after.leaderId).toBe(st(13).id);
    expect(await db.select().from(teamMembers).where(eq(teamMembers.teamId, t.id))).toHaveLength(1);
  });

  it("a new task cannot be due yesterday", async () => {
    const [t] = await db.select().from(teams).where(eq(teams.name, "С задачами"));
    const yesterday = new Date(Date.now() - 36 * 3600 * 1000);
    await expect(createTask(st(13), t.id, { title: "Вчерашняя", deadline: yesterday })).rejects.toMatchObject({ code: "RULES" });
  });
});
