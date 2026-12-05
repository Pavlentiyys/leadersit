import { describe, expect, it } from "vitest";
import { ACCESSORY_KEYS } from "@/lib/voxel/accessories";
import { ACHIEVEMENTS, achievementsForSubmission, SKIN_CATALOG } from "./cosmetics";
import { canBuy } from "./economy";

describe("cosmetics catalogue", () => {
  it("prices every registered accessory exactly once, with shop items priced and others not", () => {
    expect(SKIN_CATALOG.map((s) => s.code).sort()).toEqual([...ACCESSORY_KEYS].sort());
    for (const s of SKIN_CATALOG) expect(s.source === "shop").toBe(s.priceCoins !== null && s.priceCoins > 0);
  });

  it("every achievement-only skin is the reward of exactly one achievement, and rewards are such skins", () => {
    const achievementSkins = SKIN_CATALOG.filter((s) => s.source === "achievement").map((s) => s.code).sort();
    const rewards = ACHIEVEMENTS.flatMap((a) => (a.rewardSkin ? [a.rewardSkin] : [])).sort();
    expect(rewards).toEqual(achievementSkins);
  });

  it("canBuy explains why a purchase is refused", () => {
    const shop = { source: "shop" as const, priceCoins: 40 };
    expect(canBuy(shop, 40, false)).toEqual({ ok: true });
    expect(canBuy(shop, 25, false)).toEqual({ ok: false, reason: "Не хватает 15 монет" });
    expect(canBuy(shop, 100, true)).toMatchObject({ ok: false, reason: "Этот скин уже у тебя" });
    expect(canBuy({ source: "achievement", priceCoins: null }, 999, false)).toMatchObject({ ok: false, reason: expect.stringContaining("достижение") });
    expect(canBuy({ source: "default", priceCoins: null }, 999, false)).toMatchObject({ ok: false });
  });
});

describe("achievement rules for a submitted attempt", () => {
  const base = { kind: "graded" as const, stars: 2 as const, quiz: { correct: 3, total: 5 }, levelAfter: 1 };

  it("a first graded submission earns «Первая сцена»", () => {
    expect(achievementsForSubmission(base)).toEqual(["first-scene"]);
  });

  it("a three-star ending earns «Вожак стаи» even on practice", () => {
    expect(achievementsForSubmission({ ...base, kind: "practice", stars: 3 })).toEqual(["pack-leader"]);
  });

  it("a perfect quiz counts only on a graded attempt", () => {
    expect(achievementsForSubmission({ ...base, quiz: { correct: 5, total: 5 } })).toContain("flawless");
    expect(achievementsForSubmission({ ...base, kind: "practice", quiz: { correct: 5, total: 5 } })).not.toContain("flawless");
    expect(achievementsForSubmission({ ...base, quiz: { correct: 0, total: 0 } })).not.toContain("flawless");
  });

  it("levels unlock their milestones", () => {
    expect(achievementsForSubmission({ ...base, levelAfter: 3 })).toContain("level-3");
    expect(achievementsForSubmission({ ...base, levelAfter: 4 })).not.toContain("level-5");
    expect(achievementsForSubmission({ ...base, levelAfter: 5 })).toEqual(expect.arrayContaining(["level-3", "level-5"]));
  });
});
