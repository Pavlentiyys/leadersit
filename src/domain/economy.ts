import { plural } from "@/lib/plural";

/**
 * Game economy — separate from the study rating. XP drives levels and the leaderboard;
 * coins buy skins. Rewards are paid only for IMPROVING your best graded score, so replays
 * can't be farmed. Default numbers; the admin can tune them later via settings.
 */
export const ECONOMY = {
  xpPerScorePoint: 2,
  coinsPerScorePoints: 5, // 1 coin per 5 points of improvement
  firstCompletionBonusCoins: 10,
  levelBase: 100,
  levelExponent: 1.5,
} as const;

export type Reward = { xp: number; coins: number };

export function rewardForGradedResult(opts: { previousBest: number | null; score: number }): Reward {
  const prev = opts.previousBest ?? 0;
  const gain = Math.max(0, opts.score - prev);
  const first = opts.previousBest === null;
  return {
    xp: gain * ECONOMY.xpPerScorePoint,
    coins: Math.floor(gain / ECONOMY.coinsPerScorePoints) + (first ? ECONOMY.firstCompletionBonusCoins : 0),
  };
}

/** Cumulative XP needed to REACH level n (level 1 is free). */
export function xpForLevel(n: number): number {
  if (n <= 1) return 0;
  let total = 0;
  for (let k = 1; k < n; k++) total += Math.round(ECONOMY.levelBase * Math.pow(k, ECONOMY.levelExponent));
  return total;
}

export function levelFor(xp: number): { level: number; into: number; span: number } {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const floor = xpForLevel(level);
  return { level, into: xp - floor, span: xpForLevel(level + 1) - floor };
}

export type SkinSource = "default" | "shop" | "achievement";

export function canBuy(skin: { source: SkinSource; priceCoins: number | null }, coins: number, owned: boolean): { ok: true } | { ok: false; reason: string } {
  if (owned) return { ok: false, reason: "Этот скин уже у тебя" };
  if (skin.source === "achievement") return { ok: false, reason: "Этот скин выдаётся только за достижение" };
  if (skin.source === "default") return { ok: false, reason: "Базовый скин есть у всех" };
  if (skin.priceCoins == null) return { ok: false, reason: "Скин не продаётся" };
  if (coins < skin.priceCoins) {
    const short = skin.priceCoins - coins;
    return { ok: false, reason: `Не хватает ${short} ${plural(short, "монеты", "монет", "монет")}` };
  }
  return { ok: true };
}
