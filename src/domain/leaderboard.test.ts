import { describe, expect, it } from "vitest";
import { catBadgeRuns, BADGE_GRID } from "@/lib/voxel/badge";
import { BREED_IDS } from "@/lib/voxel/cat";
import { plural } from "@/lib/plural";
import { leaderboardWindow, rankGroups, rankStudents } from "./leaderboard";

const at = (min: number) => new Date(Date.UTC(2027, 1, 1, 10, min));

describe("rankStudents", () => {
  it("orders by XP desc, then whoever reached it first, then nickname", () => {
    const ranked = rankStudents([
      { nickname: "vera", xp: 200, xpReachedAt: at(30) },
      { nickname: "anna", xp: 400, xpReachedAt: at(50) },
      { nickname: "boris", xp: 200, xpReachedAt: at(10) },
      { nickname: "clara", xp: 200, xpReachedAt: at(10) },
    ]);
    expect(ranked.map((r) => [r.rank, r.nickname])).toEqual([
      [1, "anna"],
      [2, "boris"],
      [3, "clara"],
      [4, "vera"],
    ]);
  });

  it("students without XP come last, alphabetically — their timestamp is ignored", () => {
    const ranked = rankStudents([
      { nickname: "Яна", xp: 0, xpReachedAt: at(1) },
      { nickname: "антон", xp: 0, xpReachedAt: at(59) },
      { nickname: "Борис", xp: 0, xpReachedAt: null },
      { nickname: "zed", xp: 2, xpReachedAt: at(40) },
    ]);
    expect(ranked.map((r) => r.nickname)).toEqual(["zed", "антон", "Борис", "Яна"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  });

  it("adds the level from XP and does not mutate the input", () => {
    const input = [
      { nickname: "a", xp: 0, xpReachedAt: null },
      { nickname: "b", xp: 100, xpReachedAt: at(0) },
    ];
    const ranked = rankStudents(input);
    expect(ranked[0]).toMatchObject({ nickname: "b", level: 2 });
    expect(ranked[1]).toMatchObject({ nickname: "a", level: 1 });
    expect(input[0].nickname).toBe("a");
  });

  it("is deterministic for any input order", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ nickname: `n${i % 7}-${i}`, xp: (i % 4) * 50, xpReachedAt: at(i % 5) }));
    const a = rankStudents(rows).map((r) => r.nickname);
    const b = rankStudents([...rows].reverse()).map((r) => r.nickname);
    expect(b).toEqual(a);
  });
});

describe("leaderboardWindow", () => {
  const ranked = rankStudents(Array.from({ length: 60 }, (_, i) => ({ nickname: `s${String(i).padStart(2, "0")}`, xp: 600 - i * 10, xpReachedAt: at(0) })));

  it("pins my row with its real rank when I am outside the top", () => {
    const w = leaderboardWindow(ranked, (r) => r.nickname === "s55");
    expect(w.top).toHaveLength(50);
    expect(w.pinned).toMatchObject({ nickname: "s55", rank: 56 });
    expect(w.total).toBe(60);
  });

  it("does not pin when I am already in the top (or not in the list)", () => {
    expect(leaderboardWindow(ranked, (r) => r.nickname === "s49").pinned).toBeNull();
    expect(leaderboardWindow(ranked, () => false).pinned).toBeNull();
    expect(leaderboardWindow(ranked.slice(0, 3), (r) => r.nickname === "s02").top).toHaveLength(3);
  });
});

describe("rankGroups", () => {
  it("ranks by average XP per student, skips empty groups, rounds to one decimal", () => {
    const ranked = rankGroups([
      { name: "Большая", students: 30, totalXp: 3000 }, // 100
      { name: "Малая", students: 3, totalXp: 400 }, // 133.3
      { name: "Пустая", students: 0, totalXp: 0 },
      { name: "Ровня", students: 10, totalXp: 1000 }, // 100, fewer students
    ]);
    expect(ranked.map((g) => [g.rank, g.name, g.averageXp])).toEqual([
      [1, "Малая", 133.3],
      [2, "Большая", 100],
      [3, "Ровня", 100],
    ]);
  });
});

describe("cat badge pixels", () => {
  it("falls back to Котлид in a tuxedo with a coral bow", () => {
    const runs = catBadgeRuns(null);
    expect(runs.some((r) => r.color === "#df6a42")).toBe(true);
    expect(runs).toEqual(catBadgeRuns({ breed: "kotlid" }));
    // the contour stays inside the tile's one-cell margin and never covers the cat
    const cat = new Set(runs.filter((r) => !r.outline).flatMap((r) => Array.from({ length: r.w }, (_, i) => `${r.x + i},${r.y}`)));
    for (const r of runs.filter((r) => r.outline)) {
      expect(r.x).toBeGreaterThanOrEqual(-1);
      expect(r.x + r.w).toBeLessThanOrEqual(BADGE_GRID + 1);
      for (let i = 0; i < r.w; i++) expect(cat.has(`${r.x + i},${r.y}`)).toBe(false);
    }
  });

  it("uses the spec's coat and eye overrides, stays on the 16×16 grid", () => {
    const runs = catBadgeRuns({ breed: "british", coat: { base: "#123456", secondary: "#222222", belly: "#abcdef" }, eyes: "#00ff00" });
    const colors = new Set(runs.map((r) => r.color));
    for (const c of ["#123456", "#abcdef", "#00ff00"]) expect(colors.has(c)).toBe(true);
    for (const id of BREED_IDS) {
      for (const r of catBadgeRuns({ breed: id }).filter((r) => !r.outline)) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(BADGE_GRID);
        expect(r.y).toBeLessThan(BADGE_GRID);
      }
    }
  });

  it("breeds look different (ears, markings)", () => {
    const sig = (id: (typeof BREED_IDS)[number]) => JSON.stringify(catBadgeRuns({ breed: id }));
    expect(new Set(BREED_IDS.map(sig)).size).toBe(BREED_IDS.length);
    expect(catBadgeRuns({ breed: "mainecoon" }).some((r) => r.y === 1)).toBe(true); // ear tufts
  });
});

describe("plural", () => {
  it("picks the Russian form", () => {
    expect([1, 2, 5, 11, 21, 22, 112].map((n) => plural(n, "студент", "студента", "студентов"))).toEqual([
      "студент",
      "студента",
      "студентов",
      "студентов",
      "студент",
      "студента",
      "студентов",
    ]);
  });
});
