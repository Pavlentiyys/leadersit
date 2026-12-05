/**
 * Shop rules on a real Postgres: refusals, one-transaction purchase, concurrent double buy,
 * equipping. Each run creates its own students and removes them afterwards.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { ledger, profileStats, skins, user, userEquipped, userSkins } from "@/server/db/schema";
import { buySkin, catalogFor, coinsOf, equipSkin, getLoadout, ShopError, syncCosmeticsCatalog, unequipSlot } from "./shop";

const run = randomUUID().slice(0, 8);
const ids: string[] = [];
const mk = async (coins: number) => {
  const id = `shop-${run}-${ids.length}`;
  await db.insert(user).values({ id, name: id, email: `${id}@test.local`, emailVerified: true, role: "student", nickname: id });
  ids.push(id);
  if (coins) {
    await db.insert(ledger).values({ userId: id, currency: "coin", amount: coins, reason: "test", dedupeKey: `test:${id}` });
    await db.insert(profileStats).values({ userId: id, coins });
  }
  return id;
};
const skinId = async (code: string) => (await db.select({ id: skins.id }).from(skins).where(eq(skins.code, code)))[0].id;
const charges = (userId: string) => db.select().from(ledger).where(and(eq(ledger.userId, userId), like(ledger.dedupeKey, "purchase:%")));

beforeAll(async () => {
  await syncCosmeticsCatalog(); // idempotent: the same upsert the seed runs
});

afterAll(async () => {
  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table ledger disable trigger ledger_append_only`);
    await tx.delete(user).where(inArray(user.id, ids));
    await tx.execute(sql`alter table ledger enable trigger ledger_append_only`);
  });
});

describe("shop purchases (real Postgres)", () => {
  it("refuses when coins are short, and says how many are missing", async () => {
    const u = await mk(25);
    await expect(buySkin(u, "cap")).rejects.toThrow("Не хватает 15 монет");
    await expect(buySkin(u, "cap")).rejects.toBeInstanceOf(ShopError);
    expect(await coinsOf(u)).toBe(25);
    expect(await charges(u)).toHaveLength(0);
  });

  it("a student without any stats row has 0 coins and cannot buy", async () => {
    const u = await mk(0);
    await expect(buySkin(u, "coral-bow")).rejects.toThrow("Не хватает 30 монет");
  });

  it("achievement-only and default skins are not for sale, whatever the balance", async () => {
    const u = await mk(1000);
    await expect(buySkin(u, "crown")).rejects.toThrow(/только за достижение/);
    await expect(buySkin(u, "lanyard")).rejects.toThrow(/есть у всех/);
    await expect(buySkin(u, "no-such-skin")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await coinsOf(u)).toBe(1000);
  });

  it("a purchase charges a negative ledger entry, takes the coins and grants the skin — once", async () => {
    const u = await mk(100);
    const r = await buySkin(u, "cap");
    expect(r).toEqual({ coins: 60, title: "Кепка" });
    expect(await coinsOf(u)).toBe(60);
    const rows = await charges(u);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ currency: "coin", amount: -40, dedupeKey: `purchase:${u}:${await skinId("cap")}` });
    expect(await db.select().from(userSkins).where(eq(userSkins.userId, u))).toEqual([expect.objectContaining({ acquiredVia: "shop" })]);

    await expect(buySkin(u, "cap")).rejects.toThrow("Этот скин уже у тебя");
    expect(await coinsOf(u)).toBe(60);
    expect(await charges(u)).toHaveLength(1);
    // the catalogue reflects it
    const cat = await catalogFor(u);
    expect(cat.find((i) => i.code === "cap")).toMatchObject({ owned: true, equipped: false });
    expect(cat.find((i) => i.code === "lanyard")).toMatchObject({ owned: true, source: "default" });
    expect(cat.find((i) => i.code === "crown")).toMatchObject({ owned: false, grantedBy: { title: "Вожак стаи" } });
  });

  it("five concurrent clicks on «Купить» charge exactly once", async () => {
    const u = await mk(100);
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => buySkin(u, "glasses")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((x) => x.status === "rejected")) expect((r as PromiseRejectedResult).reason).toBeInstanceOf(ShopError);
    expect(await coinsOf(u)).toBe(55);
    expect(await charges(u)).toHaveLength(1);
    expect(await db.select().from(userSkins).where(eq(userSkins.userId, u))).toHaveLength(1);
  });

  it("concurrent buys of different items never overspend: coins for one, one succeeds", async () => {
    const u = await mk(70); // scarf 60 or party hat 55 — not both
    const results = await Promise.allSettled([buySkin(u, "scarf"), buySkin(u, "party-hat")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const left = await coinsOf(u);
    expect([10, 15]).toContain(left);
    expect(await charges(u)).toHaveLength(1);
  });

  it("the coins >= 0 check is the last line of defence", async () => {
    const u = await mk(10);
    await expect(db.update(profileStats).set({ coins: sql`${profileStats.coins} - 40` }).where(eq(profileStats.userId, u))).rejects.toThrow();
    expect(await coinsOf(u)).toBe(10);
  });
});

describe("wardrobe: equipping (real Postgres)", () => {
  it("only owned (or default) skins can be worn, one per slot", async () => {
    const u = await mk(200);
    await expect(equipSkin(u, "cap")).rejects.toThrow(/нужно получить/);
    expect(await getLoadout(u)).toEqual({});

    expect(await equipSkin(u, "lanyard")).toEqual({ neck: "lanyard" }); // everyone has the badge
    await buySkin(u, "cap");
    await buySkin(u, "headphones");
    expect(await equipSkin(u, "cap")).toEqual({ neck: "lanyard", head: "cap" });
    // same slot: replaces, never two hats
    expect(await equipSkin(u, "headphones")).toEqual({ neck: "lanyard", head: "headphones" });
    expect(await db.select().from(userEquipped).where(eq(userEquipped.userId, u))).toHaveLength(2);
    expect(await unequipSlot(u, "head")).toEqual({ neck: "lanyard" });
    expect((await catalogFor(u)).filter((i) => i.equipped).map((i) => i.code)).toEqual(["lanyard"]);
  });
});
