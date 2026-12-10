/** FR-12: peer-review rules. The teacher picks scope, anonymity, bonus and deadline; the questions are fixed. */
import { z } from "zod";

export const CRITERIA = [
  { key: "contribution", title: "Вклад", hint: "Делает свою часть работы" },
  { key: "reliability", title: "Надёжность", hint: "Держит слово и сроки" },
  { key: "communication", title: "Общение", hint: "Слышит других и говорит понятно" },
  { key: "support", title: "Поддержка", hint: "Помогает, когда кому-то трудно" },
] as const;
export type CriterionKey = (typeof CRITERIA)[number]["key"];
export type PeerScores = Record<CriterionKey, number>;

const score = z.number({ error: "Поставь оценку по каждому пункту" }).int().min(1).max(5);

export const reviewInput = z.object({
  scores: z.object({ contribution: score, reliability: score, communication: score, support: score }, { error: "Поставь оценку по каждому пункту" }),
  comment: z.string().trim().min(10, { error: "Напиши хотя бы пару слов — минимум 10 символов" }).max(1000, { error: "Комментарий — до 1000 символов" }),
});

export const roundInput = z.object({
  title: z.string().trim().min(3, { error: "Название — минимум 3 символа" }).max(80),
  scope: z.enum(["team", "group"]),
  perStudent: z.number().int().min(1).max(5).default(2),
  anonymous: z.boolean().default(true),
  bonusPoints: z.number().int().min(0, { error: "Баллы — от 0 до 10" }).max(10, { error: "Баллы — от 0 до 10" }).default(0),
  deadlineAt: z.date().nullable().default(null),
});

export type Pair = { authorId: string; targetId: string };

/** scope = team: everyone reviews every teammate. Teams of one have nobody to review. */
export function teamPairs(teams: readonly (readonly string[])[]): Pair[] {
  return teams.flatMap((members) => members.flatMap((authorId) => members.filter((t) => t !== authorId).map((targetId) => ({ authorId, targetId }))));
}

/**
 * scope = group: everyone reviews the next `perStudent` people around one circle, so each student
 * gets exactly as many reviews as they write. Pass the students already shuffled.
 */
export function groupPairs(students: readonly string[], perStudent: number): Pair[] {
  const n = students.length;
  const k = Math.min(perStudent, n - 1);
  return students.flatMap((authorId, i) => Array.from({ length: Math.max(0, k) }, (_, d) => ({ authorId, targetId: students[(i + d + 1) % n] })));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export type PeerSummary = { count: number; average: number; byCriterion: PeerScores };

/** Averages over the submitted reviews one student received; null when there are none. */
export function summarize(reviews: readonly PeerScores[]): PeerSummary | null {
  if (!reviews.length) return null;
  const mean = (f: (r: PeerScores) => number) => reviews.reduce((s, r) => s + f(r), 0) / reviews.length;
  const byCriterion = Object.fromEntries(CRITERIA.map(({ key }) => [key, round1(mean((r) => r[key]))])) as PeerScores;
  return { count: reviews.length, average: round1(mean((r) => CRITERIA.reduce((s, { key }) => s + r[key], 0) / CRITERIA.length)), byCriterion };
}

/** «Надёжное плечо»: at least two reviews averaging 4.5 or more. */
export const earnsBackbone = (s: PeerSummary | null) => !!s && s.count >= 2 && s.average >= 4.5;
