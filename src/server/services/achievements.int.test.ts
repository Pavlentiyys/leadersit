/**
 * Achievements on a real Postgres: idempotent awarding (also under concurrency), reward skins,
 * unlocking on a perfect module run, «Командный кот» when a team forms.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { moduleContent, type QuizQuestion } from "@/content/schema";
import { m1 } from "@/content/seed/m1";
import { drawQuestions, type QuizAnswer } from "@/domain/quiz";
import { db } from "@/server/db";
import { courses, enrollments, groups, moduleAttempts, profileStats, scoreEvents, skins, teams, user, userAchievements, userSkins } from "@/server/db/schema";
import { achievementGallery, award, backfillAchievements } from "./achievements";
import { answerTheoryQuestion, answerWidget, chooseScenario, markTheorySeen, startOrResume, submitAttempt } from "./attempts";
import { buySkin, catalogFor, syncCosmeticsCatalog } from "./shop";
import { createTeam, decideRequest, requestToJoin, type Actor } from "./teams";

const M1 = moduleContent.parse(m1);
const run = randomUUID().slice(0, 8);
const ids: string[] = [];
let groupId = "";

async function mkStudent(i: number) {
  const id = `ach-${run}-${i}`;
  await db.insert(user).values({ id, name: id, email: `${id}@test.local`, emailVerified: true, role: "student", nickname: id });
  await db.insert(enrollments).values({ userId: id, groupId });
  ids.push(id);
  return id;
}

function rightAnswer(q: QuizQuestion): QuizAnswer {
  switch (q.type) {
    case "single": return { type: "single", choice: q.correct };
    case "multi": return { type: "multi", choices: q.correct };
    case "truefalse": return { type: "truefalse", value: q.correct };
    case "match": return { type: "match", pairs: q.pairs };
  }
}

async function perfectRun(uid: string) {
  const attemptId = await startOrResume(uid, "styles");
  await markTheorySeen(uid, attemptId, M1.theory.blocks.map((b) => b.id));
  await answerTheoryQuestion(uid, attemptId, "q-review", "slots");
  await answerTheoryQuestion(uid, attemptId, "q-crisis", "directive");
  await answerWidget(uid, attemptId, "compass", {
    kind: "situational-compass",
    cards: { tim: { level: "D1", style: "S1" }, ryzhik: { level: "D2", style: "S2" }, sima: { level: "D3", style: "S3" }, boris: { level: "D4", style: "S4" } },
  });
  for (const a of ["one-on-ones", "continue", "s1", "s3", "s4", "authoritative", "blameless"]) await chooseScenario(uid, attemptId, a);
  const [{ seed }] = await db.select({ seed: moduleAttempts.seed }).from(moduleAttempts).where(eq(moduleAttempts.id, attemptId));
  const qs = drawQuestions(M1.quiz, seed);
  return { attemptId, result: await submitAttempt(uid, attemptId, Object.fromEntries(qs.map((q) => [q.id, rightAnswer(q)]))) };
}

const owned = async (uid: string) =>
  (await db.select({ code: skins.code, via: userSkins.acquiredVia }).from(userSkins).innerJoin(skins, eq(skins.id, userSkins.skinId)).where(eq(userSkins.userId, uid))).sort((a, b) =>
    a.code.localeCompare(b.code),
  );

beforeAll(async () => {
  await syncCosmeticsCatalog();
  const [c] = await db.select().from(courses).limit(1);
  const [g] = await db.insert(groups).values({ courseId: c.id, name: `ach-${run}` }).returning();
  groupId = g.id;
});

afterAll(async () => {
  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table ledger disable trigger ledger_append_only`);
    await tx.execute(sql`alter table audit_log disable trigger audit_log_append_only`);
    await tx.execute(sql`delete from audit_log where group_id = ${groupId}`);
    await tx.delete(teams).where(eq(teams.groupId, groupId));
    await tx.delete(user).where(inArray(user.id, ids));
    await tx.delete(groups).where(eq(groups.id, groupId));
    await tx.execute(sql`alter table ledger enable trigger ledger_append_only`);
    await tx.execute(sql`alter table audit_log enable trigger audit_log_append_only`);
  });
});

describe("awarding achievements (real Postgres)", () => {
  it("is idempotent: the second award returns nothing and grants nothing", async () => {
    const u = await mkStudent(1);
    const first = await award(u, "pack-leader", "test:1");
    expect(first).toMatchObject({ code: "pack-leader", title: "Вожак стаи", skin: { code: "crown", title: "Корона вожака" } });
    expect(await award(u, "pack-leader", "test:2")).toBeNull();
    expect(await owned(u)).toEqual([{ code: "crown", via: "achievement" }]);
    const rows = await db.select().from(userAchievements).where(eq(userAchievements.userId, u));
    expect(rows).toEqual([expect.objectContaining({ sourceRef: "test:1" })]); // the first source sticks
  });

  it("under concurrency exactly one award call wins", async () => {
    const u = await mkStudent(2);
    const got = await Promise.all(Array.from({ length: 6 }, (_, i) => award(u, "flawless", `test:${i}`)));
    expect(got.filter(Boolean)).toHaveLength(1);
    expect(await owned(u)).toEqual([{ code: "medal", via: "achievement" }]);
  });

  it("an achievement-granted skin is owned (not purchasable) afterwards", async () => {
    const u = ids[0];
    const crown = (await catalogFor(u)).find((i) => i.code === "crown");
    expect(crown).toMatchObject({ owned: true, source: "achievement" });
    await expect(buySkin(u, "crown")).rejects.toThrow(/уже у тебя/);
  });

  it("a perfect graded run of M1 unlocks «Первая сцена», «Вожак стаи», «Без единой ошибки» — and reports them once", async () => {
    const u = await mkStudent(3);
    const { attemptId, result } = await perfectRun(u);
    expect(result.total).toBe(100);
    expect(result.achievements.map((a) => a.code).sort()).toEqual(["first-scene", "flawless", "pack-leader"]);
    expect(result.achievements.find((a) => a.code === "pack-leader")?.skin).toEqual({ code: "crown", title: "Корона вожака" });
    expect((await owned(u)).map((s) => s.code)).toEqual(["crown", "medal"]);

    const gallery = await achievementGallery(u);
    expect(gallery.map((g) => g.code)).toEqual(["first-scene", "pack-leader", "flawless", "team-cat", "fair-review", "backbone", "level-3", "level-5"]);
    expect(gallery.find((g) => g.code === "flawless")?.earned).toMatchObject({ source: expect.stringMatching(/^модуль «Стили лидерства/) });
    expect(gallery.find((g) => g.code === "team-cat")).toMatchObject({ earned: null, reward: { code: "shades" } });
    void attemptId;

    // the next (second graded) perfect run unlocks nothing new
    const again = await perfectRun(u);
    expect(again.result.kind).toBe("graded");
    expect(again.result.achievements).toEqual([]);
  });

  it("«Командный кот» goes to every member once the team is formed (late joiners too)", async () => {
    const [a, b, c, d] = [await mkStudent(10), await mkStudent(11), await mkStudent(12), await mkStudent(13)];
    for (const id of [a, b, c, d]) await db.insert(scoreEvents).values({ userId: id, points: 90, reason: "setup" });
    const st = (id: string): Actor => ({ id, role: "student" });
    const team = await createTeam(st(a), `Коты ${run}`);
    await decideRequest(st(a), (await requestToJoin(st(b), team.id)).id, true);
    const has = async (id: string) => (await achievementGallery(id)).find((g) => g.code === "team-cat")?.earned ?? null;
    expect(await has(a)).toBeNull(); // two members: still forming

    const r = await decideRequest(st(a), (await requestToJoin(st(c), team.id)).id, true);
    expect(r.status).toBe("active");
    for (const id of [a, b, c]) expect(await has(id)).toMatchObject({ source: `команда «Коты ${run}»` });
    expect((await owned(a)).map((s) => s.code)).toEqual(["shades"]);

    await decideRequest(st(a), (await requestToJoin(st(d), team.id)).id, true);
    expect(await has(d)).not.toBeNull();
    expect((await db.select().from(userAchievements).where(eq(userAchievements.userId, a))).length).toBe(1);
  });

  it("the backfill catches up on levels reached before achievements existed — once", async () => {
    const u = await mkStudent(20);
    await db.insert(profileStats).values({ userId: u, xp: 400 }); // level 3
    await backfillAchievements();
    await backfillAchievements();
    const g = await achievementGallery(u);
    expect(g.find((a) => a.code === "level-3")?.earned).toMatchObject({ source: "уровень 3" });
    expect(g.find((a) => a.code === "level-5")?.earned).toBeNull();
    expect((await db.select().from(userAchievements).where(eq(userAchievements.userId, u))).length).toBe(1);
  });
});
