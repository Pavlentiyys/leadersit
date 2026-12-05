/**
 * Leaderboards (KT-10). Pure ranking rules — the service only loads rows and projects them.
 *
 * Students in a group: more XP first; on equal XP whoever reached that total earlier wins;
 * then the nickname (stable, locale-aware). Students without XP come after everyone who has
 * some, alphabetically — "who got 0 first" means nothing, so the timestamp is ignored for them.
 * Ranks are positional (1, 2, 3…): the tie-break makes every place unique.
 *
 * Groups of a course: average XP per enrolled student, so a big group can't win on headcount.
 */
import { levelFor } from "./economy";

export const LEADERBOARD_LIMIT = 50;

export type XpRow = { xp: number; xpReachedAt: Date | null; nickname: string };
export type Ranked<T> = T & { rank: number; level: number };

const collator = new Intl.Collator("ru", { sensitivity: "base", numeric: true });

export function compareXpRows(a: XpRow, b: XpRow): number {
  if (a.xp !== b.xp) return b.xp - a.xp;
  if (a.xp > 0) {
    const ta = a.xpReachedAt?.getTime() ?? Number.POSITIVE_INFINITY;
    const tb = b.xpReachedAt?.getTime() ?? Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
  }
  return collator.compare(a.nickname, b.nickname) || (a.nickname < b.nickname ? -1 : a.nickname > b.nickname ? 1 : 0);
}

export function rankStudents<T extends XpRow>(rows: readonly T[]): Ranked<T>[] {
  return [...rows].sort(compareXpRows).map((r, i) => ({ ...r, rank: i + 1, level: levelFor(Math.max(0, r.xp)).level }));
}

/**
 * What a student sees: the top `limit`, plus their own row pinned below when they are outside it
 * (with their real rank). `isMe` picks the current student without exposing ids.
 */
export function leaderboardWindow<T>(ranked: readonly T[], isMe: (row: T) => boolean, limit = LEADERBOARD_LIMIT): { top: T[]; pinned: T | null; total: number } {
  const top = ranked.slice(0, limit);
  const mine = ranked.findIndex(isMe);
  return { top, pinned: mine >= limit ? ranked[mine] : null, total: ranked.length };
}

export type GroupXpRow = { name: string; students: number; totalXp: number };
export type RankedGroup<T> = T & { rank: number; averageXp: number };

/** Average rounded to one decimal; groups without students are not ranked (nothing to average). */
export function rankGroups<T extends GroupXpRow>(rows: readonly T[]): RankedGroup<T>[] {
  return rows
    .filter((g) => g.students > 0)
    .map((g) => ({ ...g, exact: g.totalXp / g.students }))
    .sort((a, b) => b.exact - a.exact || b.students - a.students || collator.compare(a.name, b.name))
    .map(({ exact, ...g }, i) => ({ ...(g as unknown as T), rank: i + 1, averageXp: Math.round(exact * 10) / 10 }));
}
