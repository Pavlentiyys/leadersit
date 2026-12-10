/**
 * Cosmetics catalogue and achievement rules. The 3D shape of every skin lives in code
 * (src/lib/voxel/accessories.ts); this is the economy around it: price, rarity, where it comes
 * from, and what earns each achievement. The seed writes these rows into `skins` and
 * `achievements`; the services read the database (so an admin could tune prices later).
 */
import { ACCESSORIES, type AccessoryKey, type AccessorySlot } from "@/lib/voxel/accessories";
import type { SkinSource } from "./economy";

export type Rarity = "common" | "rare" | "epic";
export const RARITY_LABEL: Record<Rarity, string> = { common: "Обычный", rare: "Редкий", epic: "Эпический" };
export const SLOT_LABEL: Record<AccessorySlot, string> = { head: "Голова", eyes: "Глаза", neck: "Шея", back: "Спина", tail: "Хвост" };

export type SkinDef = { code: AccessoryKey; source: SkinSource; rarity: Rarity; priceCoins: number | null };

export const SKIN_CATALOG: SkinDef[] = [
  { code: "lanyard", source: "default", rarity: "common", priceCoins: null },
  { code: "coral-bow", source: "shop", rarity: "common", priceCoins: 30 },
  { code: "ribbon", source: "shop", rarity: "common", priceCoins: 35 },
  { code: "cap", source: "shop", rarity: "common", priceCoins: 40 },
  { code: "glasses", source: "shop", rarity: "common", priceCoins: 45 },
  { code: "party-hat", source: "shop", rarity: "common", priceCoins: 55 },
  { code: "scarf", source: "shop", rarity: "common", priceCoins: 60 },
  { code: "backpack", source: "shop", rarity: "rare", priceCoins: 80 },
  { code: "headphones", source: "shop", rarity: "rare", priceCoins: 90 },
  { code: "monocle", source: "shop", rarity: "rare", priceCoins: 110 },
  { code: "cape", source: "shop", rarity: "epic", priceCoins: 150 },
  { code: "medal", source: "achievement", rarity: "rare", priceCoins: null },
  { code: "shades", source: "achievement", rarity: "rare", priceCoins: null },
  { code: "crown", source: "achievement", rarity: "epic", priceCoins: null },
  { code: "bell", source: "achievement", rarity: "epic", priceCoins: null },
];

export const skinTitle = (code: AccessoryKey) => ACCESSORIES[code].title;

export const ACHIEVEMENT_CODES = ["first-scene", "pack-leader", "flawless", "team-cat", "fair-review", "backbone", "level-3", "level-5"] as const;
export type AchievementCode = (typeof ACHIEVEMENT_CODES)[number];

export type AchievementDef = {
  code: AchievementCode;
  title: string;
  /** how to earn it — shown on locked achievements too */
  description: string;
  rarity: Rarity;
  rewardSkin: AccessoryKey | null;
};

export const ACHIEVEMENTS: AchievementDef[] = [
  { code: "first-scene", title: "Первая сцена", description: "Сдай первую зачётную попытку любого модуля.", rarity: "common", rewardSkin: null },
  { code: "pack-leader", title: "Вожак стаи", description: "Доведи сцену с командой до финала на три звезды.", rarity: "epic", rewardSkin: "crown" },
  { code: "flawless", title: "Без единой ошибки", description: "Ответь верно на все вопросы квиза в зачётной попытке.", rarity: "rare", rewardSkin: "medal" },
  { code: "team-cat", title: "Командный кот", description: "Стань участником сформированной команды.", rarity: "rare", rewardSkin: "shades" },
  { code: "fair-review", title: "Честный отзыв", description: "Сдай все отзывы, которые назначил преподаватель, в раунде peer-review.", rarity: "common", rewardSkin: null },
  { code: "backbone", title: "Надёжное плечо", description: "Получи в раунде peer-review среднюю оценку 4,5 или выше минимум от двух человек.", rarity: "rare", rewardSkin: null },
  { code: "level-3", title: "Третий уровень", description: "Набери опыт до 3-го уровня.", rarity: "common", rewardSkin: null },
  { code: "level-5", title: "Уровень 5", description: "Набери опыт до 5-го уровня.", rarity: "epic", rewardSkin: "bell" },
];

export const achievementDef = (code: string) => ACHIEVEMENTS.find((a) => a.code === code) ?? null;

/** What a submitted attempt has earned (the service awards idempotently, so repeats are harmless). */
export function achievementsForSubmission(s: {
  kind: "graded" | "practice";
  stars: 1 | 2 | 3;
  quiz: { correct: number; total: number };
  levelAfter: number;
}): AchievementCode[] {
  const out: AchievementCode[] = [];
  if (s.kind === "graded") out.push("first-scene");
  if (s.stars === 3) out.push("pack-leader");
  if (s.kind === "graded" && s.quiz.total > 0 && s.quiz.correct === s.quiz.total) out.push("flawless");
  out.push(...achievementsForLevel(s.levelAfter));
  return out;
}

export function achievementsForLevel(level: number): AchievementCode[] {
  const out: AchievementCode[] = [];
  if (level >= 3) out.push("level-3");
  if (level >= 5) out.push("level-5");
  return out;
}

/** Ledger key of a purchase: one charge per student and skin, ever. */
export const purchaseKey = (userId: string, skinId: string) => `purchase:${userId}:${skinId}`;
