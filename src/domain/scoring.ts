import type { TheoryDoc, Weights } from "@/content/schema";

export const MAX_GRADED_ATTEMPTS = 3;
/** Grace period: an attempt started before the deadline may still be submitted within it. */
export const DEADLINE_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Theory part: 40% for reading every block, 60% for interactive blocks answered correctly
 * on the first try. A theory without interactive blocks is all about reading.
 */
export function theoryScore(doc: TheoryDoc, seen: ReadonlySet<string>, firstTryCorrect: ReadonlySet<string>): number {
  const all = doc.blocks;
  const interactive = all.filter((b) => b.type === "question" || b.type === "widget");
  const seenRatio = all.filter((b) => seen.has(b.id)).length / all.length;
  if (interactive.length === 0) return Math.round(seenRatio * 100);
  const correctRatio = interactive.filter((b) => firstTryCorrect.has(b.id)).length / interactive.length;
  return Math.round(seenRatio * 40 + correctRatio * 60);
}

export type Parts = { quiz: number; scenario: number; theory: number };

export function moduleScore(w: Weights, p: Parts): number {
  const raw = (p.quiz * w.quiz + p.scenario * w.scenario + p.theory * w.theory) / 100;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export type AttemptKind = "graded" | "practice";

/** Decide whether a newly started attempt counts toward the grade. */
export function nextAttemptKind(opts: { gradedSoFar: number; now: Date; deadline: Date | null }): AttemptKind {
  if (opts.gradedSoFar >= MAX_GRADED_ATTEMPTS) return "practice";
  if (opts.deadline && opts.now.getTime() > opts.deadline.getTime()) return "practice";
  return "graded";
}

/** A graded attempt started before the deadline still counts if submitted within the grace window. */
export function submissionCounts(opts: { startedAt: Date; submittedAt: Date; deadline: Date | null }): boolean {
  if (!opts.deadline) return true;
  if (opts.startedAt.getTime() > opts.deadline.getTime()) return false;
  return opts.submittedAt.getTime() <= opts.deadline.getTime() + DEADLINE_GRACE_MS;
}

export function bestScore(scores: readonly number[]): number | null {
  return scores.length ? Math.max(...scores) : null;
}

/** Answers & explanations unlock only when no graded attempt can still benefit from them. */
export function canRevealAnswers(opts: { gradedSoFar: number; now: Date; deadline: Date | null }): boolean {
  return nextAttemptKind(opts) === "practice";
}
