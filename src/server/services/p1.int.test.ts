/**
 * ТЗ P1 on a real Postgres: FR-14 / TC-08 (edit lock), FR-09 (attachments), FR-12 (peer-review),
 * FR-10/FR-11 (analytics and the report files). Own group, teacher and students, removed afterwards.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parsePeriod } from "@/domain/analytics";
import { TEAM_QUOTA_BYTES } from "@/domain/files";
import { db } from "@/server/db";
import { achievements, attachmentBlobs, attachments, auditLog, courses, enrollments, groups, groupTeachers, messages, peerReviews, scoreEvents, taskComments, taskEvents, tasks, teamMembers, teams, user, userAchievements } from "@/server/db/schema";
import { reportPdf, reportXlsx } from "@/server/report-files";
import { groupReport } from "./analytics";
import { addComment, chatMessages, createTask, listBoard, moveTask, postMessage, taskDetails, updateTask } from "./board";
import { attachToTask, openFile, postMessageWithFile, removeFile } from "./files";
import { setTaskLock, setTeamLock } from "./locks";
import { closeRound, groupRounds, myOpenRound, openRound, peerResultsFor, reviewsOwed, submitReview } from "./peer";
import { syncCosmeticsCatalog } from "./shop";
import { decideRequest, leaveTeam, ratingFor, requestToJoin, type Actor } from "./teams";

const run = randomUUID().slice(0, 8);
const ids: string[] = [];
const teacher: Actor = { id: `pt-${run}`, role: "teacher" };
const stranger: Actor = { id: `pt2-${run}`, role: "teacher" };
const st = (i: number): Actor => ({ id: `ps${i}-${run}`, role: "student" });
let groupId = "";
/** team A: s1 (leader), s2, s3 · team B: s4, s5 · no team: s6 */
let teamA = "";
let teamB = "";

const PDF = (size = 64) => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(size, 1)]);
const locked = { code: "LOCKED" };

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
  await syncCosmeticsCatalog();
  const [c] = await db.select().from(courses).limit(1);
  const [g] = await db.insert(groups).values({ courseId: c.id, name: `p1-${run}` }).returning();
  groupId = g.id;
  await mkUser(teacher.id, "teacher");
  await mkUser(stranger.id, "teacher");
  await db.insert(groupTeachers).values({ groupId, teacherId: teacher.id });
  for (let i = 1; i <= 6; i++) {
    await mkUser(st(i).id, "student");
    await db.insert(enrollments).values({ userId: st(i).id, groupId });
  }
  teamA = await mkTeam("Альфа", [1, 2, 3]);
  teamB = await mkTeam("Бета", [4, 5]);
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

describe("FR-14 / TC-08: edit lock", () => {
  it("only a teacher of the group locks, and only their own teams", async () => {
    await expect(setTeamLock(st(1), teamA, true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(setTeamLock(stranger, teamA, true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const t = await createTask(st(1), teamA, { title: "Чужой замок" });
    await expect(setTaskLock(st(2), t.id, true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(setTaskLock(stranger, t.id, true)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("TC-08: a locked team refuses every change to the board and its members; reading and the chat still work", async () => {
    const t = await createTask(st(1), teamA, { title: "До блокировки" });
    const file = await attachToTask(st(1), t.id, { name: "a.pdf", data: PDF() });
    await setTeamLock(teacher, teamA, true, "идёт проверка");
    const before = await taskDetails(st(1), t.id);

    await expect(createTask(st(1), teamA, { title: "Новая" })).rejects.toMatchObject(locked);
    await expect(moveTask(st(1), t.id, "done")).rejects.toMatchObject(locked);
    await expect(updateTask(st(1), t.id, { title: "Другое название" })).rejects.toMatchObject(locked);
    await expect(addComment(st(1), t.id, "Комментарий")).rejects.toMatchObject(locked);
    await expect(attachToTask(st(1), t.id, { name: "b.pdf", data: PDF() })).rejects.toMatchObject(locked);
    await expect(removeFile(st(1), file.id)).rejects.toMatchObject(locked);
    await expect(leaveTeam(st(1))).rejects.toMatchObject(locked);
    await expect(requestToJoin(st(6), teamA)).rejects.toMatchObject(locked);
    await expect(moveTask(st(1), t.id, "done")).rejects.toThrow(/идёт проверка/); // the student sees why

    expect(await taskDetails(st(1), t.id)).toEqual(before); // nothing changed, history included
    expect(await listBoard(st(1), teamA)).not.toHaveLength(0);
    await postMessage(st(1), teamA, "Почему закрыто?");

    await setTeamLock(teacher, teamA, false);
    await moveTask(st(1), t.id, "done");
  });

  it("the teacher still decides join requests in a locked team; the leader doesn't", async () => {
    const req = await requestToJoin(st(6), teamA);
    await setTeamLock(teacher, teamA, true);
    await expect(decideRequest(st(1), req.id, true)).rejects.toMatchObject(locked);
    await decideRequest(teacher, req.id, false);
    await setTeamLock(teacher, teamA, false);
  });

  it("locking one task leaves the rest of the board editable, and shows up in its history", async () => {
    const a = await createTask(st(1), teamA, { title: "Закрытая" });
    const b = await createTask(st(1), teamA, { title: "Открытая" });
    await setTaskLock(teacher, a.id, true, "оценено");
    await setTaskLock(teacher, a.id, true, "ещё раз"); // already locked: no second event
    await expect(moveTask(st(1), a.id, "todo")).rejects.toMatchObject(locked);
    await expect(addComment(st(1), a.id, "Комментарий")).rejects.toMatchObject(locked);
    await moveTask(st(1), b.id, "todo");
    await setTaskLock(teacher, a.id, false);
    await moveTask(st(1), a.id, "todo");
    const { events } = await taskDetails(st(1), a.id);
    expect(events.map((e) => e.action)).toEqual(["moved", "unlocked", "locked", "created"]);
    const log = await db.select().from(auditLog).where(and(eq(auditLog.groupId, groupId), eq(auditLog.entityId, a.id)));
    expect(log.map((l) => l.action).sort()).toEqual(["task.created", "task.locked", "task.moved", "task.unlocked"]);
  });

  it("a lock taken while a student is saving wins or loses cleanly — never both", async () => {
    const t = await createTask(st(1), teamA, { title: "Гонка" });
    const [move] = await Promise.allSettled([moveTask(st(1), t.id, "review"), setTeamLock(teacher, teamA, true)]);
    const { task } = await taskDetails(st(1), t.id);
    expect(task.status).toBe(move.status === "fulfilled" ? "review" : "backlog");
    await expect(moveTask(st(1), t.id, "done")).rejects.toMatchObject(locked);
    await setTeamLock(teacher, teamA, false);
  });
});

describe("FR-09: attachments", () => {
  it("stores the bytes as uploaded and lists the file on the task and in its history", async () => {
    const t = await createTask(st(1), teamA, { title: "С файлом" });
    const data = PDF(2000);
    const f = await attachToTask(st(1), t.id, { name: "макет.pdf", data });
    const got = await openFile(st(2), f.id);
    expect(got).toMatchObject({ name: "макет.pdf", mime: "application/pdf" });
    expect(Buffer.compare(got.data, data)).toBe(0);
    const d = await taskDetails(st(1), t.id);
    expect(d.files).toMatchObject([{ id: f.id, name: "макет.pdf", size: data.length, uploader: st(1).id }]);
    expect(d.events[0]).toMatchObject({ action: "attached", meta: { file: "макет.pdf" } });
    expect((await listBoard(st(1), teamA)).find((x) => x.id === t.id)?.files).toBe(1);
  });

  it("the file is for the team and its teacher only", async () => {
    const t = await createTask(st(1), teamA, { title: "Закрытый файл" });
    const f = await attachToTask(st(1), t.id, { name: "a.pdf", data: PDF() });
    await openFile(teacher, f.id);
    await expect(openFile(st(4), f.id)).rejects.toMatchObject({ code: "FORBIDDEN" }); // another team
    await expect(openFile(st(6), f.id)).rejects.toMatchObject({ code: "FORBIDDEN" }); // no team
    await expect(openFile(stranger, f.id)).rejects.toMatchObject({ code: "FORBIDDEN" }); // another teacher
    await expect(attachToTask(st(4), t.id, { name: "b.pdf", data: PDF() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(attachToTask(teacher, t.id, { name: "b.pdf", data: PDF() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(openFile(st(1), randomUUID())).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("a chat message may carry a file, with or without text; a bad file posts nothing", async () => {
    const before = (await chatMessages(st(1), teamA)).length;
    await postMessageWithFile(st(1), teamA, "", { name: "схема.pdf", data: PDF() });
    await expect(postMessageWithFile(st(1), teamA, "вот", { name: "virus.exe", data: PDF() })).rejects.toMatchObject({ code: "RULES" });
    await expect(postMessageWithFile(st(4), teamA, "вот", { name: "a.pdf", data: PDF() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const msgs = await chatMessages(teacher, teamA);
    expect(msgs).toHaveLength(before + 1);
    expect(msgs.at(-1)).toMatchObject({ body: "", files: [{ name: "схема.pdf" }] });
  });

  it("only the uploader removes a file, its contents go too, and chat files stay", async () => {
    const t = await createTask(st(1), teamA, { title: "Удаление" });
    const f = await attachToTask(st(1), t.id, { name: "a.pdf", data: PDF() });
    await expect(removeFile(st(2), f.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await removeFile(st(1), f.id);
    await expect(openFile(st(1), f.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.select().from(attachmentBlobs).where(eq(attachmentBlobs.attachmentId, f.id))).toHaveLength(0);
    const inChat = await postMessageWithFile(st(1), teamA, "", { name: "c.pdf", data: PDF() });
    await expect(removeFile(st(1), inChat.id)).rejects.toMatchObject({ code: "RULES" });
  });

  it("the team's quota holds even when uploads race", async () => {
    const t = await createTask(st(4), teamB, { title: "Квота" });
    const mb = (n: number) => PDF(n * 1024 * 1024 - 9);
    for (let i = 0; i < 4; i++) await attachToTask(st(4), t.id, { name: `${i}.pdf`, data: mb(4) });
    // 16 of 20 MB used: of three simultaneous 4 MB uploads exactly one fits
    const r = await Promise.allSettled([5, 6, 7].map((i) => attachToTask(st(4), t.id, { name: `${i}.pdf`, data: mb(4) })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const [{ used }] = await db.select({ used: sql<number>`sum(${attachments.size})::int` }).from(attachments).where(eq(attachments.teamId, teamB));
    expect(used).toBeLessThanOrEqual(TEAM_QUOTA_BYTES);
    await db.delete(attachments).where(eq(attachments.teamId, teamB));
  });
});

describe("FR-12: peer-review", () => {
  const good = (n: number) => ({ scores: { contribution: n, reliability: n, communication: n, support: n }, comment: "Всегда готов помочь команде" });
  let roundId = "";

  it("a teacher opens a round in their own group; one at a time", async () => {
    const rules = { title: "Итоги спринта", scope: "team", anonymous: true, bonusPoints: 3 };
    await expect(openRound(stranger, groupId, rules)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(openRound(st(1), groupId, rules)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(openRound(teacher, groupId, { ...rules, deadlineAt: new Date(Date.now() - 1000) })).rejects.toMatchObject({ code: "RULES" });
    const r = await openRound(teacher, groupId, rules);
    roundId = r.id;
    expect(r.reviews).toBe(6 + 2); // Альфа 3×2, Бета 2×1
    await expect(openRound(teacher, groupId, rules)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("a student reviews their teammates and nobody else; a review can be rewritten", async () => {
    const mine = (await myOpenRound(st(1)))!;
    expect(mine.reviews.map((r) => r.nickname).sort()).toEqual([st(2).id, st(3).id]);
    expect(await myOpenRound(st(6))).toBeNull(); // no team — nobody to review
    expect(await reviewsOwed(st(1).id)).toBe(2);
    await expect(submitReview(st(2), mine.reviews[0].id, good(5))).rejects.toMatchObject({ code: "NOT_FOUND" }); // someone else's review
    await expect(submitReview(teacher, mine.reviews[0].id, good(5))).rejects.toMatchObject({ code: "FORBIDDEN" });

    const first = await submitReview(st(1), mine.reviews[0].id, good(1));
    expect(first.allDone).toBe(false);
    for (const r of mine.reviews) await submitReview(st(1), r.id, good(5)); // rewrites the first
    expect(await reviewsOwed(st(1).id)).toBe(0);
    const badges = await db.select({ code: achievements.code }).from(userAchievements).innerJoin(achievements, eq(achievements.id, userAchievements.achievementId)).where(eq(userAchievements.userId, st(1).id));
    expect(badges.map((b) => b.code)).toContain("fair-review");
  });

  it("nobody sees results before the round closes; the journal doesn't say whom a review is about", async () => {
    for (const r of (await myOpenRound(st(3)))!.reviews.filter((r) => r.nickname === st(2).id)) await submitReview(st(3), r.id, good(4));
    expect(await peerResultsFor(st(2).id, false)).toEqual([]);
    const log = await db.select().from(auditLog).where(and(eq(auditLog.groupId, groupId), eq(auditLog.action, "peer.reviewed")));
    expect(log.length).toBeGreaterThan(0);
    for (const l of log) expect([l.entityId, l.meta]).toEqual([null, null]);
  });

  it("closing publishes results, pays the bonus once and freezes the reviews", async () => {
    const owned = (await myOpenRound(st(1)))!.reviews[0].id;
    const before = { done: await ratingFor(st(1).id), partial: await ratingFor(st(3).id) };
    const r = await Promise.allSettled([closeRound(teacher, roundId), closeRound(teacher, roundId)]); // a double click
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);

    expect(await ratingFor(st(1).id)).toBe(before.done + 3); // wrote both
    expect(await ratingFor(st(3).id)).toBe(before.partial); // wrote one of two
    expect(await db.select().from(scoreEvents).where(inArray(scoreEvents.userId, ids))).toHaveLength(1);
    await expect(submitReview(st(1), owned, good(2))).rejects.toMatchObject({ code: "RULES" });

    const [res] = await peerResultsFor(st(2).id, false);
    expect(res.summary).toMatchObject({ count: 2, average: 4.5 });
    expect(res.comments.map((c) => c.author)).toEqual([null, null]); // anonymous for the student…
    const [forTeacher] = await peerResultsFor(st(2).id, true);
    expect(forTeacher.comments.map((c) => c.author).sort()).toEqual([st(1).id, st(3).id]); // …not for the teacher
    const badges = await db.select({ code: achievements.code }).from(userAchievements).innerJoin(achievements, eq(achievements.id, userAchievements.achievementId)).where(eq(userAchievements.userId, st(2).id));
    expect(badges.map((b) => b.code)).toContain("backbone"); // 4.5 from two people
  });

  it("the teacher's report shows progress and names; other teachers get nothing", async () => {
    const [rep] = await groupRounds(teacher, groupId);
    expect(rep).toMatchObject({ assigned: 8, submitted: 3 });
    expect(rep.students.find((s) => s.id === st(1).id)).toMatchObject({ written: 2, toWrite: 2 });
    await expect(groupRounds(stranger, groupId)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("group scope gives everyone the same load; a passed deadline stops submissions", async () => {
    const r = await openRound(teacher, groupId, { title: "Вся группа", scope: "group", perStudent: 2, deadlineAt: new Date(Date.now() + 60_000) });
    const rows = await db.select().from(peerReviews).where(eq(peerReviews.roundId, r.id));
    for (let i = 1; i <= 6; i++) expect([rows.filter((x) => x.authorId === st(i).id).length, rows.filter((x) => x.targetId === st(i).id).length]).toEqual([2, 2]);
    await db.execute(sql`update peer_rounds set deadline_at = now() - interval '1 minute' where id = ${r.id}`);
    const mine = (await myOpenRound(st(6)))!;
    expect(mine.overdue).toBe(true);
    expect(await reviewsOwed(st(6).id)).toBe(0);
    await expect(submitReview(st(6), mine.reviews[0].id, good(5))).rejects.toThrow(/Срок сдачи/);
    await closeRound(teacher, r.id);
    expect(await peerResultsFor(st(6).id, false)).toEqual([]); // nothing written — nothing to show
  });
});

describe("FR-10 / FR-11: analytics and export", () => {
  let gid = "";
  let teamX = "";
  let teamY = "";
  const NOW = new Date("2026-12-10T12:00:00+03:00");
  const at = (s: string) => new Date(`${s}+03:00`);
  const period = parsePeriod({ from: "2026-12-01", to: "2026-12-10" });

  beforeAll(async () => {
    const [c] = await db.select().from(courses).limit(1);
    const [g] = await db.insert(groups).values({ courseId: c.id, name: `p1-an-${run}` }).returning();
    gid = g.id;
    await db.insert(groupTeachers).values({ groupId: gid, teacherId: teacher.id });
    for (const i of [11, 12, 13]) {
      await mkUser(st(i).id, "student");
      await db.insert(enrollments).values({ userId: st(i).id, groupId: gid });
    }
    const mk = async (name: string, members: number[]) => {
      const [t] = await db.insert(teams).values({ groupId: gid, name, status: "active", leaderId: st(members[0]).id }).returning();
      await db.insert(teamMembers).values(members.map((i) => ({ teamId: t.id, userId: st(i).id })));
      return t.id;
    };
    teamX = await mk("=Икс", [11, 12]); // a name that Excel would read as a formula
    teamY = await mk("Игрек", [13]);
    const add = async (teamId: string, number: number, title: string, who: number | null, created: string, deadline: string | null, moves: [string, "todo" | "review" | "done"][]) => {
      const status = moves.at(-1)?.[1] ?? "backlog";
      const [t] = await db.insert(tasks).values({ teamId, number, title, status, assigneeId: who ? st(who).id : null, createdAt: at(created), deadline: deadline ? new Date(`${deadline}T00:00:00Z`) : null }).returning();
      for (const [when, to] of moves) await db.insert(taskEvents).values({ taskId: t.id, actorId: st(11).id, action: "moved", toStatus: to, createdAt: at(when) });
      return t.id;
    };
    const t1 = await add(teamX, 1, "В срок", 11, "2026-12-01T10:00:00", "2026-12-05", [["2026-12-05T20:00:00", "done"]]);
    // finished, returned, finished again late: the last time counts
    await add(teamX, 2, "Вернули и доделали", 12, "2026-12-01T10:00:00", "2026-12-05", [["2026-12-04T10:00:00", "done"], ["2026-12-06T10:00:00", "review"], ["2026-12-08T10:00:00", "done"]]);
    // was done, reopened, still open and overdue: not completed
    await add(teamX, 3, "Открыли заново", 11, "2026-12-02T10:00:00", "2026-12-07", [["2026-12-03T10:00:00", "done"], ["2026-12-04T10:00:00", "todo"]]);
    await add(teamY, 1, "Старая", 13, "2026-11-01T10:00:00", null, [["2026-11-05T10:00:00", "done"]]);
    await db.insert(messages).values([
      { teamId: teamX, authorId: st(11).id, body: "раз", createdAt: at("2026-12-03T10:00:00") },
      { teamId: teamX, authorId: st(12).id, body: "два", createdAt: at("2026-12-04T10:00:00") },
      { teamId: teamY, authorId: st(13).id, body: "три", createdAt: at("2026-11-04T10:00:00") },
    ]);
    await db.insert(taskComments).values({ taskId: t1, authorId: st(12).id, body: "ок", createdAt: at("2026-12-04T10:00:00") });
  });

  afterAll(async () => {
    await db.execute(sql`alter table task_events disable trigger task_events_append_only`);
    await db.delete(teams).where(eq(teams.groupId, gid));
    await db.execute(sql`alter table task_events enable trigger task_events_append_only`);
    await db.delete(user).where(inArray(user.id, [11, 12, 13].map((i) => st(i).id)));
    await db.delete(groups).where(eq(groups.id, gid));
  });

  it("the figures match the events", async () => {
    const r = await groupReport(teacher, gid, null, period, NOW);
    expect(r.total).toEqual({ created: 3, completed: 2, withDeadline: 2, onTime: 1, onTimePct: 50, open: 1, overdue: 1, messages: 2, comments: 1 });
    expect(r.students.find((s) => s.id === st(11).id)!.figures).toMatchObject({ completed: 1, onTimePct: 100, open: 1, overdue: 1, messages: 1, comments: 0 });
    expect(r.students.find((s) => s.id === st(12).id)!.figures).toMatchObject({ completed: 1, onTimePct: 0, messages: 1, comments: 1 });
    expect(r.tasks.map((t) => [t.title, t.due])).toEqual([["В срок", "on-time"], ["Вернули и доделали", "late"], ["Открыли заново", "overdue"]]);
  });

  it("the report covers the chosen team and period only", async () => {
    const y = await groupReport(teacher, gid, teamY, period, NOW);
    expect([y.students.map((s) => s.id), y.teams.map((t) => t.name), y.tasks]).toEqual([[st(13).id], ["Игрек"], []]);
    const november = await groupReport(teacher, gid, teamY, parsePeriod({ from: "2026-11-01", to: "2026-11-30" }), NOW);
    expect(november.total).toMatchObject({ created: 1, completed: 1, messages: 1 });
    expect(november.tasks.map((t) => t.title)).toEqual(["Старая"]);
  });

  it("only the group's teacher gets it, and only with that group's teams", async () => {
    await expect(groupReport(stranger, gid, null, period)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(groupReport(st(11), gid, null, period)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(groupReport(teacher, gid, teamA, period)).rejects.toMatchObject({ code: "NOT_FOUND" }); // a team of another group
    await expect(groupReport(teacher, "не-uuid", null, period)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("produces real .xlsx and .pdf files", async () => {
    const r = await groupReport(teacher, gid, null, period, NOW);
    const xlsx = await reportXlsx(r);
    expect(xlsx.subarray(0, 2).toString()).toBe("PK");
    const pdf = await reportPdf(r);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(5000);
    if (process.env.KEEP_REPORT) {
      const fs = await import("node:fs");
      fs.writeFileSync("/tmp/report.xlsx", xlsx);
      fs.writeFileSync("/tmp/report.pdf", pdf);
    }
  });
});
