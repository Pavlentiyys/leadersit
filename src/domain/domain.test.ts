import { describe, expect, it } from "vitest";
import { moduleContent, type QuizQuestion } from "@/content/schema";
import { m1 } from "@/content/seed/m1";
import { m2 } from "@/content/seed/m2";
import { findForbiddenKeys, quizQuestionDTO, scenarioNodeDTO, theoryBlockDTO } from "./dto";
import { canBuy, levelFor, rewardForGradedResult, xpForLevel } from "./economy";
import { checkTeam, moduleAccess, studyRating, teamHealth } from "./progress";
import { drawQuestions, gradeQuiz, isCorrect } from "./quiz";
import { endingOf, ScenarioError, startRun, step } from "./scenario";
import { canRevealAnswers, moduleScore, nextAttemptKind, submissionCounts, theoryScore } from "./scoring";

const M1 = moduleContent.parse(m1);
const M2 = moduleContent.parse(m2);

describe("scenario engine", () => {
  it("applies effects, clamps meters, records the path and resolves the router", () => {
    let s = startRun(M1.scenario);
    expect(s.nodeId).toBe("n1");
    s = step(M1.scenario, s, "one-on-ones"); // trust +10, deadline -5
    expect(s.meters).toEqual({ morale: 50, trust: 50, deadline: 45 });
    s = step(M1.scenario, s, "continue"); // narration n3 → n5
    for (const c of ["s1", "s3", "s4", "authoritative", "blameless"]) s = step(M1.scenario, s, c);
    expect(endingOf(M1.scenario, s)?.id).toBe("e1");
    expect(s.path).toEqual(["one-on-ones", "continue", "s1", "s3", "s4", "authoritative", "blameless"]);
  });

  it("rejects choices that are not in the current scene and actions after the end", () => {
    const s = startRun(M1.scenario);
    expect(() => step(M1.scenario, s, "s4")).toThrow(ScenarioError);
    expect(() => step(M1.scenario, s, "continue")).toThrow(ScenarioError);
  });

  it("never lets meters leave 0..100", () => {
    let s = startRun(M2.scenario);
    for (const c of ["adults", "public"]) s = step(M2.scenario, s, c); // heavy losses
    for (const v of Object.values(s.meters)) expect(v).toBeGreaterThanOrEqual(0);
  });
});

describe("quiz", () => {
  it("draws deterministically per seed, covers all topics and differs across seeds", () => {
    const a = drawQuestions(M1.quiz, 42).map((q) => q.id);
    expect(drawQuestions(M1.quiz, 42).map((q) => q.id)).toEqual(a);
    expect(a).toHaveLength(8);
    const topics = new Set(drawQuestions(M1.quiz, 42).map((q) => q.topic));
    expect(topics.size).toBe(new Set(M1.quiz.pool.map((q) => q.topic)).size);
    expect(drawQuestions(M1.quiz, 43).map((q) => q.id)).not.toEqual(a);
  });

  it("grades all four types all-or-nothing", () => {
    const pool = M1.quiz.pool;
    const byType = (t: QuizQuestion["type"]) => pool.find((q) => q.type === t)!;
    const single = byType("single"), multi = byType("multi"), tf = byType("truefalse"), match = byType("match");
    if (single.type !== "single" || multi.type !== "multi" || tf.type !== "truefalse" || match.type !== "match") throw new Error();
    expect(isCorrect(single, { type: "single", choice: single.correct })).toBe(true);
    expect(isCorrect(multi, { type: "multi", choices: [multi.correct[0]] })).toBe(false); // partial = wrong
    expect(isCorrect(multi, { type: "multi", choices: [...multi.correct].reverse() })).toBe(true);
    expect(isCorrect(tf, { type: "truefalse", value: !tf.correct })).toBe(false);
    expect(isCorrect(match, { type: "match", pairs: match.pairs })).toBe(true);
    expect(isCorrect(match, { type: "match", pairs: { ...match.pairs, d1: "s2" } })).toBe(false);
    expect(isCorrect(single, { type: "truefalse", value: true })).toBe(false); // type mismatch
  });

  it("scores missing answers as wrong and reports wrong topics", () => {
    const qs = drawQuestions(M1.quiz, 7);
    const g = gradeQuiz(qs, {});
    expect(g).toMatchObject({ score: 0, correct: 0, total: 8 });
    expect(g.wrongTopics.length).toBeGreaterThan(0);
  });
});

describe("scoring & attempts", () => {
  it("weights parts and rounds", () => {
    expect(moduleScore({ quiz: 40, scenario: 40, theory: 20 }, { quiz: 75, scenario: 70, theory: 100 })).toBe(78);
    expect(moduleScore({ quiz: 40, scenario: 40, theory: 20 }, { quiz: 0, scenario: 0, theory: 0 })).toBe(0);
  });

  it("theory: reading is 40%, first-try interactive answers 60%", () => {
    const all = new Set(M1.theory.blocks.map((b) => b.id));
    const interactive = new Set(M1.theory.blocks.filter((b) => b.type === "question" || b.type === "widget").map((b) => b.id));
    expect(theoryScore(M1.theory, all, interactive)).toBe(100);
    expect(theoryScore(M1.theory, all, new Set())).toBe(40);
    expect(theoryScore(M1.theory, new Set(), new Set())).toBe(0);
  });

  it("allows 3 graded attempts, then practice; deadline turns new attempts into practice", () => {
    const now = new Date("2027-02-10T12:00:00Z");
    expect(nextAttemptKind({ gradedSoFar: 2, now, deadline: null })).toBe("graded");
    expect(nextAttemptKind({ gradedSoFar: 3, now, deadline: null })).toBe("practice");
    expect(nextAttemptKind({ gradedSoFar: 0, now, deadline: new Date("2027-02-09T00:00:00Z") })).toBe("practice");
    expect(canRevealAnswers({ gradedSoFar: 3, now, deadline: null })).toBe(true);
    expect(canRevealAnswers({ gradedSoFar: 1, now, deadline: null })).toBe(false);
  });

  it("counts a submission started before the deadline within 24h grace", () => {
    const deadline = new Date("2027-02-10T20:59:59Z");
    expect(submissionCounts({ startedAt: new Date("2027-02-10T20:00:00Z"), submittedAt: new Date("2027-02-11T10:00:00Z"), deadline })).toBe(true);
    expect(submissionCounts({ startedAt: new Date("2027-02-10T20:00:00Z"), submittedAt: new Date("2027-02-12T10:00:00Z"), deadline })).toBe(false);
    expect(submissionCounts({ startedAt: new Date("2027-02-11T00:00:00Z"), submittedAt: new Date("2027-02-11T00:10:00Z"), deadline })).toBe(false);
  });
});

describe("progress, rating, teams (ТЗ)", () => {
  const now = new Date("2027-02-10T12:00:00Z");
  it("locks a module until the previous one is done and its date has come", () => {
    expect(moduleAccess({ order: 1, previousCompleted: false, opensAt: null, now })).toEqual({ state: "open" });
    expect(moduleAccess({ order: 2, previousCompleted: false, opensAt: null, now }).state).toBe("locked-previous");
    expect(moduleAccess({ order: 2, previousCompleted: true, opensAt: new Date("2027-02-17T00:00:00Z"), now }).state).toBe("locked-date");
    expect(moduleAccess({ order: 2, previousCompleted: true, opensAt: new Date("2027-02-01T00:00:00Z"), now }).state).toBe("open");
  });

  it("study rating = avg over open modules (unattempted = 0) + teacher points, clamped", () => {
    expect(studyRating({ openModuleBest: [80, null], teacherPoints: 0 })).toBe(40);
    expect(studyRating({ openModuleBest: [90, 90], teacherPoints: 25 })).toBe(100);
    expect(studyRating({ openModuleBest: [], teacherPoints: -5 })).toBe(0);
  });

  it("TC-02: a team of two is not confirmed", () => {
    const r = checkTeam([70, 80], 50);
    expect(r.ok).toBe(false);
    expect(r.reasons.join()).toMatch(/минимум 3/);
  });
  it("TC-03: four students averaging 49 are refused with the calculation shown", () => {
    const r = checkTeam([49, 49, 49, 49], 50);
    expect(r.ok).toBe(false);
    expect(r.reasons.join()).toMatch(/49 ниже порога 50/);
    expect(r.reasons.join()).toMatch(/\(49 \+ 49 \+ 49 \+ 49\) \/ 4/);
  });
  it("TC-04: four students averaging 60 form a team", () => {
    expect(checkTeam([50, 60, 70, 60], 50)).toMatchObject({ ok: true, average: 60 });
  });
  it("flags formed teams that shrink or drop below the threshold (ТЗ 3.3)", () => {
    expect(teamHealth([60, 60], 50)).toBe("needs-adjustment");
    expect(teamHealth([40, 45, 50], 50)).toBe("below-threshold");
    expect(teamHealth([60, 60, 60], 50)).toBe("ok");
  });
});

describe("economy", () => {
  it("pays only for improving the best graded score, plus a first-completion bonus", () => {
    expect(rewardForGradedResult({ previousBest: null, score: 80 })).toEqual({ xp: 160, coins: 26 });
    expect(rewardForGradedResult({ previousBest: 80, score: 70 })).toEqual({ xp: 0, coins: 0 });
    expect(rewardForGradedResult({ previousBest: 80, score: 92 })).toEqual({ xp: 24, coins: 2 });
  });
  it("levels grow progressively", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100)).toMatchObject({ level: 2, into: 0 });
    expect(xpForLevel(4) - xpForLevel(3)).toBeGreaterThan(xpForLevel(3) - xpForLevel(2));
  });
  it("refuses buying achievement-only, owned or unaffordable skins", () => {
    expect(canBuy({ source: "achievement", priceCoins: null }, 999, false).ok).toBe(false);
    expect(canBuy({ source: "shop", priceCoins: 50 }, 49, false)).toEqual({ ok: false, reason: "Не хватает 1 монеты" });
    expect(canBuy({ source: "shop", priceCoins: 50 }, 80, true).ok).toBe(false);
    expect(canBuy({ source: "shop", priceCoins: 50 }, 50, false).ok).toBe(true);
  });
});

describe("client projections never leak answers", () => {
  it.each([
    ["M1", M1],
    ["M2", M2],
  ])("%s: scenario, quiz and theory DTOs are clean", (_n, mod) => {
    const nodes = mod.scenario.nodes.filter((n) => n.type !== "router").map(scenarioNodeDTO);
    const quiz = mod.quiz.pool.map((q) => quizQuestionDTO(q, 1234));
    const theory = mod.theory.blocks.map(theoryBlockDTO);
    expect(findForbiddenKeys({ nodes, quiz, theory })).toEqual([]);
    // widget answer data must not survive in any form
    const serialized = JSON.stringify(theory);
    expect(serialized).not.toMatch(/"(level|style|quadrant|trap|why|answer)"/);
  });

  it("still exposes what the player needs", () => {
    const w = M1.theory.blocks.map(theoryBlockDTO).find((b) => b.type === "widget");
    expect(w && w.type === "widget" && Array.isArray(w.publicConfig.cards)).toBe(true);
  });
});
