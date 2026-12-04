import { z } from "zod";
import type { QuizQuestion, QuizSpec } from "@/content/schema";
import { hash32, shuffled } from "./random";

/**
 * Draw an attempt's questions from the pool: spread across topics first so every attempt covers
 * the module, then fill. Deterministic in `seed`, so the server can recompute it at grading time.
 */
export function drawQuestions(spec: QuizSpec, seed: number): QuizQuestion[] {
  const order = shuffled(spec.pool, seed);
  const picked: QuizQuestion[] = [];
  const seenTopics = new Set<string>();
  for (const q of order) {
    if (picked.length >= spec.perAttempt) break;
    if (!seenTopics.has(q.topic)) {
      picked.push(q);
      seenTopics.add(q.topic);
    }
  }
  for (const q of order) {
    if (picked.length >= spec.perAttempt) break;
    if (!picked.includes(q)) picked.push(q);
  }
  return picked;
}

/** Per-question option order for an attempt (also deterministic). */
export function optionSeed(attemptSeed: number, questionId: string) {
  return (attemptSeed ^ hash32(questionId)) >>> 0;
}

export const quizAnswer = z.union([
  z.object({ type: z.literal("single"), choice: z.string() }),
  z.object({ type: z.literal("multi"), choices: z.array(z.string()).max(10) }),
  z.object({ type: z.literal("truefalse"), value: z.boolean() }),
  z.object({ type: z.literal("match"), pairs: z.record(z.string(), z.string()) }),
]);
export type QuizAnswer = z.infer<typeof quizAnswer>;

/** All-or-nothing grading per question: partial credit would reward guessing on multi/match. */
export function isCorrect(q: QuizQuestion, a: QuizAnswer): boolean {
  if (q.type !== a.type) return false;
  switch (q.type) {
    case "single":
      return a.type === "single" && a.choice === q.correct;
    case "truefalse":
      return a.type === "truefalse" && a.value === q.correct;
    case "multi": {
      if (a.type !== "multi") return false;
      const got = new Set(a.choices);
      return got.size === q.correct.length && q.correct.every((c) => got.has(c));
    }
    case "match": {
      if (a.type !== "match") return false;
      const keys = Object.keys(q.pairs);
      return keys.length === Object.keys(a.pairs).length && keys.every((k) => a.pairs[k] === q.pairs[k]);
    }
  }
}

export type QuizGrade = { score: number; correct: number; total: number; wrongTopics: string[] };

/** Missing answers count as wrong. Score is 0..100, rounded. */
export function gradeQuiz(questions: QuizQuestion[], answers: Record<string, QuizAnswer | undefined>): QuizGrade {
  let correct = 0;
  const wrong = new Set<string>();
  for (const q of questions) {
    const a = answers[q.id];
    if (a && isCorrect(q, a)) correct++;
    else wrong.add(q.topic);
  }
  const total = questions.length;
  return { score: total ? Math.round((correct / total) * 100) : 0, correct, total, wrongTopics: [...wrong] };
}
