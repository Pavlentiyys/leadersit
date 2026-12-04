/** Module unlocking, the study rating and the ТЗ team-formation rules. */

export type ModuleAccess =
  | { state: "open" }
  | { state: "locked-previous"; previousOrder: number }
  | { state: "locked-date"; opensAt: Date };

/**
 * A module opens when the previous one has a submitted graded attempt (any score) AND the
 * group's open date has passed. No open date set → no date lock.
 */
export function moduleAccess(opts: { order: number; previousCompleted: boolean; opensAt: Date | null; now: Date }): ModuleAccess {
  if (opts.order > 1 && !opts.previousCompleted) return { state: "locked-previous", previousOrder: opts.order - 1 };
  if (opts.opensAt && opts.now.getTime() < opts.opensAt.getTime()) return { state: "locked-date", opensAt: opts.opensAt };
  return { state: "open" };
}

/**
 * Study rating (0..100): average best score over modules already OPEN for the group
 * (an unattempted open module counts as 0) plus the teacher's point adjustments.
 */
export function studyRating(opts: { openModuleBest: (number | null)[]; teacherPoints: number }): number {
  const n = opts.openModuleBest.length;
  const avg = n ? opts.openModuleBest.reduce<number>((s, v) => s + (v ?? 0), 0) / n : 0;
  return Math.max(0, Math.min(100, Math.round(avg + opts.teacherPoints)));
}

export const TEAM_MIN = 3;
export const TEAM_MAX = 5;

export type TeamCheck = {
  ok: boolean;
  average: number;
  /** Human-readable explanation shown when the team cannot be activated (ТЗ 3.2). */
  reasons: string[];
};

export function checkTeam(ratings: readonly number[], threshold: number): TeamCheck {
  const reasons: string[] = [];
  const average = ratings.length ? Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10 : 0;
  if (ratings.length < TEAM_MIN) reasons.push(`В команде ${ratings.length} чел., нужно минимум ${TEAM_MIN}.`);
  if (ratings.length > TEAM_MAX) reasons.push(`В команде ${ratings.length} чел., максимум — ${TEAM_MAX}.`);
  if (ratings.length && average < threshold) {
    reasons.push(`Средний рейтинг ${average.toLocaleString("ru-RU")} ниже порога ${threshold}: (${ratings.join(" + ")}) / ${ratings.length} = ${average.toLocaleString("ru-RU")}.`);
  }
  return { ok: reasons.length === 0, average, reasons };
}

/** Status of an already formed team when membership or ratings change (ТЗ 3.3). */
export function teamHealth(ratings: readonly number[], threshold: number): "ok" | "needs-adjustment" | "below-threshold" {
  if (ratings.length < TEAM_MIN || ratings.length > TEAM_MAX) return "needs-adjustment";
  const avg = ratings.reduce((s, r) => s + r, 0) / ratings.length;
  return avg < threshold ? "below-threshold" : "ok";
}
