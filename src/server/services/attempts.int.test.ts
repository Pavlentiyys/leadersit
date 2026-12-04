import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { moduleContent, type QuizQuestion } from "@/content/schema";
import { m1 } from "@/content/seed/m1";
import { drawQuestions, type QuizAnswer } from "@/domain/quiz";
import { db } from "@/server/db";
import { enrollments, groups, ledger, moduleAttempts, moduleResults, profileStats, user } from "@/server/db/schema";
import { answerTheoryQuestion, answerWidget, AttemptError, chooseScenario, listModules, markTheorySeen, startOrResume, submitAttempt } from "./attempts";

const M1 = moduleContent.parse(m1);
const uid = `test-${randomUUID()}`;

function rightAnswer(q: QuizQuestion): QuizAnswer {
  switch (q.type) {
    case "single": return { type: "single", choice: q.correct };
    case "multi": return { type: "multi", choices: q.correct };
    case "truefalse": return { type: "truefalse", value: q.correct };
    case "match": return { type: "match", pairs: q.pairs };
  }
}

async function attemptSeed(id: string) {
  const [a] = await db.select({ seed: moduleAttempts.seed }).from(moduleAttempts).where(eq(moduleAttempts.id, id));
  return a.seed;
}

/** Perfect run of M1: read everything, answer theory right first time, best path, all quiz right. */
async function perfectRun(attemptId: string) {
  await markTheorySeen(uid, attemptId, M1.theory.blocks.map((b) => b.id));
  await answerTheoryQuestion(uid, attemptId, "q-review", "slots");
  await answerTheoryQuestion(uid, attemptId, "q-crisis", "directive");
  await answerWidget(uid, attemptId, "compass", {
    kind: "situational-compass",
    cards: { tim: { level: "D1", style: "S1" }, ryzhik: { level: "D2", style: "S2" }, sima: { level: "D3", style: "S3" }, boris: { level: "D4", style: "S4" } },
  });
  for (const a of ["one-on-ones", "continue", "s1", "s3", "s4", "authoritative", "blameless"]) await chooseScenario(uid, attemptId, a);
  const qs = drawQuestions(M1.quiz, await attemptSeed(attemptId));
  return submitAttempt(uid, attemptId, Object.fromEntries(qs.map((q) => [q.id, rightAnswer(q)])));
}

async function quickPoorRun(attemptId: string) {
  for (const a of ["solo", "nights", "hide", "pacesetting", "skip"]) await chooseScenario(uid, attemptId, a);
  return submitAttempt(uid, attemptId, {});
}

beforeAll(async () => {
  const [g] = await db.select().from(groups).where(eq(groups.name, "Демо-группа")).limit(1);
  if (!g) throw new Error("Run `yarn db:seed` first");
  await db.insert(user).values({ id: uid, name: "Тест Тестов", email: `${uid}@test.local`, emailVerified: true, role: "student", nickname: uid.slice(0, 24) });
  await db.insert(enrollments).values({ userId: uid, groupId: g.id });
});

afterAll(async () => {
  // the ledger is append-only by trigger; test cleanup is the one place allowed to bypass it
  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table ledger disable trigger ledger_append_only`);
    await tx.delete(user).where(eq(user.id, uid));
    await tx.execute(sql`alter table ledger enable trigger ledger_append_only`);
  });
});

describe("student attempt flow (real Postgres)", () => {
  it("keeps M2 locked until M1 has a submitted graded attempt", async () => {
    const list = await listModules(uid);
    expect(list.find((m) => m.slug === "one-on-one")?.access.state).toBe("locked-previous");
    await expect(startOrResume(uid, "one-on-one")).rejects.toMatchObject({ code: "LOCKED" });
  });

  it("refuses to submit before the scene is finished", async () => {
    const id = await startOrResume(uid, "styles");
    await expect(submitAttempt(uid, id, {})).rejects.toMatchObject({ code: "SCENARIO_UNFINISHED" });
  });

  it("a perfect run scores 100, pays XP and coins once, and cannot be submitted twice", async () => {
    const id = await startOrResume(uid, "styles"); // resumes the open attempt from the previous test
    const res = await perfectRun(id);
    expect(res).toMatchObject({ kind: "graded", attemptNo: 1, counted: true, total: 100, parts: { theory: 100, scenario: 100, quiz: 100 } });
    expect(res.reward).toEqual({ xp: 200, coins: 30 });
    expect(res.review).toBeNull(); // two graded attempts left → answers stay hidden
    await expect(submitAttempt(uid, id, {})).rejects.toBeInstanceOf(AttemptError);

    const [stats] = await db.select().from(profileStats).where(eq(profileStats.userId, uid));
    expect(stats).toMatchObject({ xp: 200, coins: 30 });
    expect(await db.select().from(ledger).where(eq(ledger.userId, uid))).toHaveLength(2);
    const [best] = await db.select().from(moduleResults).where(eq(moduleResults.userId, uid));
    expect(best.bestScore).toBe(100);
  });

  it("five concurrent starts open exactly one attempt", async () => {
    const ids = await Promise.all(Array.from({ length: 5 }, () => startOrResume(uid, "one-on-one")));
    expect(new Set(ids).size).toBe(1);
    const open = await db
      .select()
      .from(moduleAttempts)
      .where(and(eq(moduleAttempts.userId, uid), eq(moduleAttempts.status, "in_progress")));
    expect(open).toHaveLength(1);
  });

  it("allows three graded attempts, then only practice; worse scores pay nothing", async () => {
    const second = await quickPoorRun(await startOrResume(uid, "styles"));
    expect(second).toMatchObject({ kind: "graded", attemptNo: 2, reward: { xp: 0, coins: 0 } });
    const third = await quickPoorRun(await startOrResume(uid, "styles"));
    expect(third).toMatchObject({ kind: "graded", attemptNo: 3 });
    expect(third.review).not.toBeNull(); // no graded attempts left → the review unlocks
    const fourth = await quickPoorRun(await startOrResume(uid, "styles"));
    expect(fourth).toMatchObject({ kind: "practice", attemptNo: null, counted: false, reward: { xp: 0, coins: 0 } });
    const [best] = await db.select().from(moduleResults).where(eq(moduleResults.userId, uid));
    expect(best.bestScore).toBe(100);
  });
});
