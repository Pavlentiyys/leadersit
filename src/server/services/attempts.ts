import "server-only";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import type { ModuleContent } from "@/content/schema";
import { quizQuestionDTO, scenarioNodeDTO, theoryBlockDTO, type QuizQuestionDTO, type ScenarioStepDTO, type TheoryBlockDTO } from "@/domain/dto";
import { achievementsForSubmission } from "@/domain/cosmetics";
import { levelFor, rewardForGradedResult } from "@/domain/economy";
import { moduleAccess, type ModuleAccess } from "@/domain/progress";
import { drawQuestions, gradeQuiz, isCorrect, type QuizAnswer } from "@/domain/quiz";
import { currentNode, endingOf, ScenarioError, startRun, step, STAR_SCORE, type RunState } from "@/domain/scenario";
import { canRevealAnswers, moduleScore, nextAttemptKind, submissionCounts, theoryScore } from "@/domain/scoring";
import { gradeWidget, type WidgetAnswer, type WidgetFeedback } from "@/domain/widgets";
import { db } from "@/server/db";
import {
  attemptTheory,
  enrollments,
  groupModuleSchedule,
  ledger,
  moduleAttempts,
  moduleResults,
  modules,
  moduleVersions,
  profileStats,
  quizResponses,
  scenarioRuns,
} from "@/server/db/schema";
import { awardMany, type UnlockedAchievement } from "./achievements";

export class AttemptError extends Error {
  constructor(
    public code: "NOT_FOUND" | "LOCKED" | "NOT_ENROLLED" | "FINISHED" | "INVALID" | "SCENARIO_UNFINISHED",
    message: string,
  ) {
    super(message);
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/* ───────────────────────── module list (map) ───────────────────────── */

export type ModuleCard = {
  slug: string;
  order: number;
  title: string;
  summary: string;
  access: ModuleAccess;
  /** a graded attempt was submitted — the rule that opens the next module */
  completed: boolean;
  best: number | null;
  gradedUsed: number;
  inProgress: boolean;
  deadline: Date | null;
};

export async function listModules(userId: string, now = new Date()): Promise<ModuleCard[]> {
  const [enr] = await db.select({ groupId: enrollments.groupId }).from(enrollments).where(eq(enrollments.userId, userId)).limit(1);
  const mods = await db
    .select({ id: modules.id, slug: modules.slug, order: modules.orderIdx, title: modules.title, content: moduleVersions.content })
    .from(modules)
    .innerJoin(moduleVersions, eq(moduleVersions.id, modules.currentVersionId))
    .orderBy(asc(modules.orderIdx));
  const schedule = enr
    ? await db.select().from(groupModuleSchedule).where(eq(groupModuleSchedule.groupId, enr.groupId))
    : [];
  const results = await db.select().from(moduleResults).where(eq(moduleResults.userId, userId));
  const attempts = await db
    .select({ moduleId: moduleAttempts.moduleId, kind: moduleAttempts.kind, status: moduleAttempts.status })
    .from(moduleAttempts)
    .where(eq(moduleAttempts.userId, userId));

  let previousCompleted = true;
  return mods.map((m) => {
    const sch = schedule.find((s) => s.moduleId === m.id);
    const mine = attempts.filter((a) => a.moduleId === m.id);
    const gradedSubmitted = mine.filter((a) => a.kind === "graded" && a.status === "submitted").length;
    const access = moduleAccess({ order: m.order, previousCompleted, opensAt: sch?.opensAt ?? null, now });
    previousCompleted = gradedSubmitted > 0;
    return {
      slug: m.slug,
      order: m.order,
      title: m.title,
      summary: m.content.summary,
      access,
      completed: gradedSubmitted > 0,
      best: results.find((r) => r.moduleId === m.id)?.bestScore ?? null,
      gradedUsed: mine.filter((a) => a.kind === "graded").length,
      inProgress: mine.some((a) => a.status === "in_progress"),
      deadline: sch?.deadlineAt ?? null,
    };
  });
}

/* ───────────────────────── start / resume ───────────────────────── */

export async function startOrResume(userId: string, slug: string, now = new Date()): Promise<string> {
  const cards = await listModules(userId, now);
  const card = cards.find((c) => c.slug === slug);
  if (!card) throw new AttemptError("NOT_FOUND", "Модуль не найден");
  if (card.access.state !== "open") throw new AttemptError("LOCKED", "Модуль пока закрыт");

  try {
    return await createAttempt(userId, slug, card.deadline, now);
  } catch (e) {
    // a concurrent request already opened (or numbered) an attempt: hand back the open one
    if (isUniqueViolation(e)) {
      const [open] = await db
        .select({ id: moduleAttempts.id })
        .from(moduleAttempts)
        .innerJoin(modules, eq(modules.id, moduleAttempts.moduleId))
        .where(and(eq(moduleAttempts.userId, userId), eq(modules.slug, slug), eq(moduleAttempts.status, "in_progress")))
        .limit(1);
      if (open) return open.id;
    }
    throw e;
  }
}

function isUniqueViolation(e: unknown) {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

async function createAttempt(userId: string, slug: string, deadline: Date | null, now: Date): Promise<string> {
  return db.transaction(async (tx) => {
    const [mod] = await tx.select().from(modules).where(eq(modules.slug, slug)).for("update").limit(1);
    const [open] = await tx
      .select({ id: moduleAttempts.id })
      .from(moduleAttempts)
      .where(and(eq(moduleAttempts.userId, userId), eq(moduleAttempts.moduleId, mod.id), eq(moduleAttempts.status, "in_progress")))
      .limit(1);
    if (open) return open.id;

    const [{ n }] = await tx
      .select({ n: count() })
      .from(moduleAttempts)
      .where(and(eq(moduleAttempts.userId, userId), eq(moduleAttempts.moduleId, mod.id), eq(moduleAttempts.kind, "graded")));
    const kind = nextAttemptKind({ gradedSoFar: n, now, deadline });
    const [version] = await tx.select().from(moduleVersions).where(eq(moduleVersions.id, mod.currentVersionId!)).limit(1);
    const seed = Math.floor(Math.random() * 2 ** 31);
    const [attempt] = await tx
      .insert(moduleAttempts)
      .values({ userId, moduleId: mod.id, moduleVersionId: version.id, kind, attemptNo: kind === "graded" ? n + 1 : null, seed })
      .returning({ id: moduleAttempts.id });
    await tx.insert(attemptTheory).values({ attemptId: attempt.id });
    await tx.insert(scenarioRuns).values({ attemptId: attempt.id, state: startRun(version.content.scenario) });
    return attempt.id;
  });
}

/* ───────────────────────── loading an attempt ───────────────────────── */

async function lockAttempt(tx: Tx, userId: string, attemptId: string) {
  const [row] = await tx
    .select({ attempt: moduleAttempts, content: moduleVersions.content, slug: modules.slug })
    .from(moduleAttempts)
    .innerJoin(moduleVersions, eq(moduleVersions.id, moduleAttempts.moduleVersionId))
    .innerJoin(modules, eq(modules.id, moduleAttempts.moduleId))
    .where(and(eq(moduleAttempts.id, attemptId), eq(moduleAttempts.userId, userId)))
    .for("update", { of: moduleAttempts })
    .limit(1);
  if (!row) throw new AttemptError("NOT_FOUND", "Попытка не найдена");
  return row;
}

function scenarioStepDTO(content: ModuleContent, state: RunState): ScenarioStepDTO {
  return { node: scenarioNodeDTO(currentNode(content.scenario, state)), meters: state.meters, step: state.path.length };
}

export type AttemptView = {
  id: string;
  slug: string;
  title: string;
  kind: "graded" | "practice";
  attemptNo: number | null;
  status: "in_progress" | "submitted" | "abandoned";
  theory: { blocks: TheoryBlockDTO[]; seen: string[]; answered: Record<string, boolean> };
  scenario: ScenarioStepDTO & { finished: boolean; startMeters: ScenarioStepDTO["meters"] };
  quiz: QuizQuestionDTO[];
};

export async function getAttemptView(userId: string, attemptId: string): Promise<AttemptView> {
  return db.transaction(async (tx) => {
    const { attempt, content, slug } = await lockAttempt(tx, userId, attemptId);
    const [theory] = await tx.select().from(attemptTheory).where(eq(attemptTheory.attemptId, attemptId));
    const [run] = await tx.select().from(scenarioRuns).where(eq(scenarioRuns.attemptId, attemptId));
    return {
      id: attempt.id,
      slug,
      title: content.title,
      kind: attempt.kind,
      attemptNo: attempt.attemptNo,
      status: attempt.status,
      theory: { blocks: content.theory.blocks.map(theoryBlockDTO), seen: theory?.seen ?? [], answered: theory?.firstTry ?? {} },
      scenario: { ...scenarioStepDTO(content, run.state), finished: !!run.finishedAt, startMeters: content.scenario.startMeters },
      quiz: drawQuestions(content.quiz, attempt.seed).map((q) => quizQuestionDTO(q, attempt.seed)),
    };
  });
}

/* ───────────────────────── theory ───────────────────────── */

export async function markTheorySeen(userId: string, attemptId: string, blockIds: string[]) {
  await db.transaction(async (tx) => {
    const { attempt, content } = await lockAttempt(tx, userId, attemptId);
    if (attempt.status !== "in_progress") return;
    const valid = new Set(content.theory.blocks.map((b) => b.id));
    const [row] = await tx.select().from(attemptTheory).where(eq(attemptTheory.attemptId, attemptId));
    const seen = new Set(row.seen);
    for (const id of blockIds) if (valid.has(id)) seen.add(id);
    await tx.update(attemptTheory).set({ seen: [...seen] }).where(eq(attemptTheory.attemptId, attemptId));
  });
}

export async function answerTheoryQuestion(userId: string, attemptId: string, blockId: string, optionId: string) {
  return db.transaction(async (tx) => {
    const { attempt, content } = await lockAttempt(tx, userId, attemptId);
    if (attempt.status !== "in_progress") throw new AttemptError("FINISHED", "Попытка уже завершена");
    const block = content.theory.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== "question") throw new AttemptError("INVALID", "Такого вопроса нет");
    const correct = block.correct === optionId;
    const [row] = await tx.select().from(attemptTheory).where(eq(attemptTheory.attemptId, attemptId));
    if (!(blockId in row.firstTry)) {
      await tx.update(attemptTheory).set({ firstTry: { ...row.firstTry, [blockId]: correct } }).where(eq(attemptTheory.attemptId, attemptId));
    }
    return { correct, correctOption: block.correct, explanation: block.explanation };
  });
}

export async function answerWidget(userId: string, attemptId: string, blockId: string, answer: WidgetAnswer): Promise<WidgetFeedback> {
  return db.transaction(async (tx) => {
    const { attempt, content } = await lockAttempt(tx, userId, attemptId);
    if (attempt.status !== "in_progress") throw new AttemptError("FINISHED", "Попытка уже завершена");
    const block = content.theory.blocks.find((b) => b.id === blockId);
    if (!block || block.type !== "widget") throw new AttemptError("INVALID", "Такого задания нет");
    const fb = gradeWidget(block, answer);
    const [row] = await tx.select().from(attemptTheory).where(eq(attemptTheory.attemptId, attemptId));
    if (!(blockId in row.firstTry)) {
      await tx.update(attemptTheory).set({ firstTry: { ...row.firstTry, [blockId]: fb.correct } }).where(eq(attemptTheory.attemptId, attemptId));
    }
    return fb;
  });
}

/* ───────────────────────── scenario ───────────────────────── */

export async function chooseScenario(userId: string, attemptId: string, action: string) {
  return db.transaction(async (tx) => {
    const { attempt, content } = await lockAttempt(tx, userId, attemptId);
    if (attempt.status !== "in_progress") throw new AttemptError("FINISHED", "Попытка уже завершена");
    const [run] = await tx.select().from(scenarioRuns).where(eq(scenarioRuns.attemptId, attemptId)).for("update");
    let next: RunState;
    try {
      next = step(content.scenario, run.state, action);
    } catch (e) {
      if (e instanceof ScenarioError) throw new AttemptError("INVALID", e.message);
      throw e;
    }
    const ended = endingOf(content.scenario, next);
    await tx
      .update(scenarioRuns)
      .set({ state: next, finishedAt: ended ? new Date() : null })
      .where(eq(scenarioRuns.attemptId, attemptId));
    const prev = run.state.meters;
    return {
      ...scenarioStepDTO(content, next),
      finished: !!ended,
      delta: { morale: next.meters.morale - prev.morale, trust: next.meters.trust - prev.trust, deadline: next.meters.deadline - prev.deadline },
    };
  });
}

/* ───────────────────────── submit ───────────────────────── */

export type SubmitResult = {
  kind: "graded" | "practice";
  attemptNo: number | null;
  counted: boolean;
  parts: { theory: number; scenario: number; quiz: number };
  total: number;
  previousBest: number | null;
  ending: { title: string; text: string; stars: 1 | 2 | 3 };
  quiz: { correct: number; total: number; wrongTopics: string[] };
  reward: { xp: number; coins: number };
  level: { before: number; after: number; xp: number; into: number; span: number };
  /** correct answers + explanations, only once no graded attempt can still benefit */
  review: { id: string; prompt: string; correct: boolean; explanation: string }[] | null;
  /** achievements this submission unlocked for the first time (reward skins already granted) */
  achievements: UnlockedAchievement[];
};

export async function submitAttempt(userId: string, attemptId: string, answers: Record<string, QuizAnswer>, now = new Date()): Promise<SubmitResult> {
  return db.transaction(async (tx) => {
    const { attempt, content } = await lockAttempt(tx, userId, attemptId);
    if (attempt.status !== "in_progress") throw new AttemptError("FINISHED", "Эта попытка уже сдана");
    const [run] = await tx.select().from(scenarioRuns).where(eq(scenarioRuns.attemptId, attemptId));
    const ending = endingOf(content.scenario, run.state);
    if (!ending) throw new AttemptError("SCENARIO_UNFINISHED", "Сначала доиграй сцену до конца");

    const questions = drawQuestions(content.quiz, attempt.seed);
    const grade = gradeQuiz(questions, answers);
    const [theory] = await tx.select().from(attemptTheory).where(eq(attemptTheory.attemptId, attemptId));
    const firstTryCorrect = new Set(Object.entries(theory.firstTry).filter(([, ok]) => ok).map(([id]) => id));
    const parts = { theory: theoryScore(content.theory, new Set(theory.seen), firstTryCorrect), scenario: STAR_SCORE[ending.stars], quiz: grade.score };
    const total = moduleScore(content.weights, parts);

    const [sch] = await tx
      .select({ deadline: groupModuleSchedule.deadlineAt })
      .from(groupModuleSchedule)
      .innerJoin(enrollments, eq(enrollments.groupId, groupModuleSchedule.groupId))
      .where(and(eq(enrollments.userId, userId), eq(groupModuleSchedule.moduleId, attempt.moduleId)))
      .limit(1);
    const deadline = sch?.deadline ?? null;
    const counted = attempt.kind === "graded" && submissionCounts({ startedAt: attempt.startedAt, submittedAt: now, deadline });

    // persist answers (only the drawn questions)
    const drawnIds = new Set(questions.map((q) => q.id));
    const rows = questions
      .filter((q) => answers[q.id])
      .map((q) => ({ attemptId, questionId: q.id, answer: answers[q.id], correct: isCorrect(q, answers[q.id]) }));
    if (rows.length) await tx.insert(quizResponses).values(rows).onConflictDoNothing();
    void drawnIds;

    await tx
      .update(moduleAttempts)
      .set({ status: "submitted", submittedAt: now, theoryScore: parts.theory, scenarioScore: parts.scenario, quizScore: parts.quiz, totalScore: total, counted })
      .where(eq(moduleAttempts.id, attemptId));

    // best result + economy (only for counted graded attempts)
    const [prevResult] = await tx
      .select()
      .from(moduleResults)
      .where(and(eq(moduleResults.userId, userId), eq(moduleResults.moduleId, attempt.moduleId)))
      .for("update");
    const previousBest = prevResult?.bestScore ?? null;
    let reward = { xp: 0, coins: 0 };
    if (counted) {
      reward = rewardForGradedResult({ previousBest, score: total });
      if (previousBest === null || total > previousBest) {
        await tx
          .insert(moduleResults)
          .values({ userId, moduleId: attempt.moduleId, bestAttemptId: attemptId, bestScore: total })
          .onConflictDoUpdate({ target: [moduleResults.userId, moduleResults.moduleId], set: { bestAttemptId: attemptId, bestScore: total, updatedAt: now } });
      }
    }

    const [statsBefore] = await tx.select().from(profileStats).where(eq(profileStats.userId, userId)).for("update");
    const xpBefore = statsBefore?.xp ?? 0;
    if (reward.xp > 0 || reward.coins > 0) {
      const entries = [
        reward.xp > 0 && { userId, currency: "xp" as const, amount: reward.xp, reason: `Модуль «${content.title}»`, dedupeKey: `attempt:${attemptId}:xp` },
        reward.coins > 0 && { userId, currency: "coin" as const, amount: reward.coins, reason: `Модуль «${content.title}»`, dedupeKey: `attempt:${attemptId}:coin` },
      ].filter(Boolean) as (typeof ledger.$inferInsert)[];
      await tx.insert(ledger).values(entries).onConflictDoNothing();
      await tx
        .insert(profileStats)
        .values({ userId, xp: reward.xp, coins: reward.coins, xpReachedAt: now })
        .onConflictDoUpdate({
          target: profileStats.userId,
          set: { xp: sql`${profileStats.xp} + ${reward.xp}`, coins: sql`${profileStats.coins} + ${reward.coins}`, xpReachedAt: reward.xp > 0 ? now : sql`${profileStats.xpReachedAt}` },
        });
    }
    const xpAfter = xpBefore + reward.xp;
    const lvl = levelFor(xpAfter);

    // achievements ride on the same transaction: they exist only if the submission does
    const unlocked = await awardMany(
      userId,
      achievementsForSubmission({ kind: attempt.kind, stars: ending.stars, quiz: { correct: grade.correct, total: grade.total }, levelAfter: lvl.level }),
      `attempt:${attemptId}`,
      tx,
    );

    const [{ n: gradedSoFar }] = await tx
      .select({ n: count() })
      .from(moduleAttempts)
      .where(and(eq(moduleAttempts.userId, userId), eq(moduleAttempts.moduleId, attempt.moduleId), eq(moduleAttempts.kind, "graded")));
    const reveal = attempt.kind === "practice" || canRevealAnswers({ gradedSoFar, now, deadline });

    return {
      kind: attempt.kind,
      attemptNo: attempt.attemptNo,
      counted,
      parts,
      total,
      previousBest,
      ending: { title: ending.title, text: ending.text, stars: ending.stars },
      quiz: { correct: grade.correct, total: grade.total, wrongTopics: grade.wrongTopics },
      reward,
      level: { before: levelFor(xpBefore).level, after: lvl.level, xp: xpAfter, into: lvl.into, span: lvl.span },
      review: reveal
        ? questions.map((q) => ({ id: q.id, prompt: q.prompt, correct: answers[q.id] ? isCorrect(q, answers[q.id]) : false, explanation: q.explanation }))
        : null,
      achievements: unlocked,
    };
  });
}

/** For the result page after reload: latest submitted attempt of a module. */
export async function lastSubmitted(userId: string, slug: string) {
  const [row] = await db
    .select({ id: moduleAttempts.id, total: moduleAttempts.totalScore, kind: moduleAttempts.kind, no: moduleAttempts.attemptNo })
    .from(moduleAttempts)
    .innerJoin(modules, eq(modules.id, moduleAttempts.moduleId))
    .where(and(eq(moduleAttempts.userId, userId), eq(modules.slug, slug), inArray(moduleAttempts.status, ["submitted"])))
    .orderBy(sql`${moduleAttempts.submittedAt} desc`)
    .limit(1);
  return row ?? null;
}
