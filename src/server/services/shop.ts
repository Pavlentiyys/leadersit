import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { ACHIEVEMENTS, purchaseKey, SKIN_CATALOG, type Rarity } from "@/domain/cosmetics";
import { canBuy, type SkinSource } from "@/domain/economy";
import { ACCESSORIES, ACCESSORY_SLOTS, isAccessoryKey, sanitizeLoadout, type AccessoryKey, type AccessorySlot, type Loadout } from "@/lib/voxel/accessories";
import { db } from "@/server/db";
import { achievements, ledger, profileStats, skins, userEquipped, userSkins } from "@/server/db/schema";

export class ShopError extends Error {
  constructor(
    public code: "NOT_FOUND" | "RULES",
    message: string,
  ) {
    super(message);
  }
}

export type ShopItem = {
  code: AccessoryKey;
  title: string;
  slot: AccessorySlot;
  rarity: Rarity;
  source: SkinSource;
  priceCoins: number | null;
  owned: boolean;
  equipped: boolean;
  /** for achievement-only skins: the achievement that grants it */
  grantedBy: { title: string; description: string } | null;
};

const RARITY_ORDER: Record<Rarity, number> = { common: 0, rare: 1, epic: 2 };

/** The whole catalogue from the student's point of view. Unknown model keys (no 3D builder) are hidden. */
export async function catalogFor(userId: string): Promise<ShopItem[]> {
  const rows = await db
    .select({ s: skins, achTitle: achievements.title, achDescription: achievements.description })
    .from(skins)
    .leftJoin(achievements, eq(achievements.rewardSkinId, skins.id))
    .orderBy(asc(skins.priceCoins), asc(skins.title));
  const owned = new Set((await db.select({ id: userSkins.skinId }).from(userSkins).where(eq(userSkins.userId, userId))).map((r) => r.id));
  const equipped = new Set((await db.select({ id: userEquipped.skinId }).from(userEquipped).where(eq(userEquipped.userId, userId))).map((r) => r.id));
  return rows
    .filter(({ s }) => isAccessoryKey(s.modelKey) && s.slot !== "body")
    .map(({ s, achTitle, achDescription }) => ({
      code: s.modelKey as AccessoryKey,
      title: s.title,
      slot: s.slot as AccessorySlot,
      rarity: s.rarity,
      source: s.source,
      priceCoins: s.priceCoins,
      owned: s.source === "default" || owned.has(s.id),
      equipped: equipped.has(s.id),
      grantedBy: s.source === "achievement" && achTitle ? { title: achTitle, description: achDescription ?? "" } : null,
    }))
    .sort((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity] || (a.priceCoins ?? 0) - (b.priceCoins ?? 0) || a.title.localeCompare(b.title, "ru"));
}

export async function coinsOf(userId: string): Promise<number> {
  const [s] = await db.select({ coins: profileStats.coins }).from(profileStats).where(eq(profileStats.userId, userId)).limit(1);
  return s?.coins ?? 0;
}

/** What the cat wears now, by slot (model keys). */
export async function getLoadout(userId: string): Promise<Loadout> {
  const rows = await db
    .select({ slot: userEquipped.slot, key: skins.modelKey })
    .from(userEquipped)
    .innerJoin(skins, eq(skins.id, userEquipped.skinId))
    .where(eq(userEquipped.userId, userId));
  return sanitizeLoadout(Object.fromEntries(rows.map((r) => [r.slot, r.key])));
}

async function skinByCode(code: string) {
  const [s] = await db.select().from(skins).where(eq(skins.code, code)).limit(1);
  if (!s || !isAccessoryKey(s.modelKey)) throw new ShopError("NOT_FOUND", "Такого скина нет");
  return s;
}

/**
 * Buy a shop skin in ONE transaction: lock the student's stats row (serialises concurrent buys),
 * check the rules on fresh data, write a negative ledger entry with a per-(student, skin) dedupe
 * key, take the coins (the coins >= 0 check constraint is the last line of defence), grant the
 * skin. A second concurrent click waits for the lock, then sees the skin owned and is refused.
 */
export async function buySkin(userId: string, code: string): Promise<{ coins: number; title: string }> {
  const skin = await skinByCode(code);
  return db.transaction(async (tx) => {
    const [stats] = await tx.select({ coins: profileStats.coins }).from(profileStats).where(eq(profileStats.userId, userId)).for("update").limit(1);
    const coins = stats?.coins ?? 0;
    const [have] = await tx
      .select({ id: userSkins.skinId })
      .from(userSkins)
      .where(and(eq(userSkins.userId, userId), eq(userSkins.skinId, skin.id)))
      .limit(1);
    const verdict = canBuy({ source: skin.source, priceCoins: skin.priceCoins }, coins, !!have);
    if (!verdict.ok) throw new ShopError("RULES", verdict.reason);
    const price = skin.priceCoins!;

    const charged = await tx
      .insert(ledger)
      .values({ userId, currency: "coin", amount: -price, reason: `Покупка «${skin.title}»`, dedupeKey: purchaseKey(userId, skin.id) })
      .onConflictDoNothing()
      .returning({ id: ledger.id });
    let left = coins;
    if (charged.length) {
      const [after] = await tx
        .update(profileStats)
        .set({ coins: sql`${profileStats.coins} - ${price}` })
        .where(eq(profileStats.userId, userId))
        .returning({ coins: profileStats.coins });
      left = after.coins;
    }
    // (no charge row inserted = this skin was paid for before; restore it without charging twice)
    await tx.insert(userSkins).values({ userId, skinId: skin.id, acquiredVia: "shop" }).onConflictDoNothing();
    return { coins: left, title: skin.title };
  });
}

/** Put an owned skin on (replaces whatever was in that slot). */
export async function equipSkin(userId: string, code: string): Promise<Loadout> {
  const skin = await skinByCode(code);
  if (skin.slot === "body") throw new ShopError("RULES", "Этот скин нельзя надеть");
  if (skin.source !== "default") {
    const [have] = await db
      .select({ id: userSkins.skinId })
      .from(userSkins)
      .where(and(eq(userSkins.userId, userId), eq(userSkins.skinId, skin.id)))
      .limit(1);
    if (!have) throw new ShopError("RULES", "Сначала этот скин нужно получить");
  }
  await db
    .insert(userEquipped)
    .values({ userId, slot: skin.slot, skinId: skin.id })
    .onConflictDoUpdate({ target: [userEquipped.userId, userEquipped.slot], set: { skinId: skin.id } });
  return getLoadout(userId);
}

export async function unequipSlot(userId: string, slot: AccessorySlot): Promise<Loadout> {
  if (!ACCESSORY_SLOTS.includes(slot)) throw new ShopError("RULES", "Нет такого места");
  await db.delete(userEquipped).where(and(eq(userEquipped.userId, userId), eq(userEquipped.slot, slot)));
  return getLoadout(userId);
}

/**
 * Write the code catalogue (src/domain/cosmetics.ts) into `skins` and `achievements`.
 * Idempotent upsert by code — run by the seed; prices and titles follow the code.
 */
export async function syncCosmeticsCatalog() {
  await db.transaction(async (tx) => {
    for (const s of SKIN_CATALOG) {
      const row = { code: s.code, title: ACCESSORIES[s.code].title, slot: ACCESSORIES[s.code].slot, rarity: s.rarity, source: s.source, priceCoins: s.priceCoins, modelKey: s.code };
      await tx.insert(skins).values(row).onConflictDoUpdate({ target: skins.code, set: row });
    }
    const ids = new Map((await tx.select({ id: skins.id, code: skins.code }).from(skins)).map((r) => [r.code, r.id]));
    for (const a of ACHIEVEMENTS) {
      const row = { code: a.code, title: a.title, description: a.description, rarity: a.rarity, rewardSkinId: a.rewardSkin ? (ids.get(a.rewardSkin) ?? null) : null };
      await tx.insert(achievements).values(row).onConflictDoUpdate({ target: achievements.code, set: row });
    }
  });
  return { skins: SKIN_CATALOG.length, achievements: ACHIEVEMENTS.length };
}
