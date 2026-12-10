import { describe, expect, it } from "vitest";
import { earnsBackbone, groupPairs, reviewInput, roundInput, summarize, teamPairs } from "./peer";

const s = (n: number) => ({ contribution: n, reliability: n, communication: n, support: n });

describe("peer-review: who reviews whom", () => {
  it("team scope: everyone reviews each teammate and nobody else", () => {
    expect(teamPairs([["a", "b", "c"], ["d"], ["e", "f"]])).toEqual([
      { authorId: "a", targetId: "b" },
      { authorId: "a", targetId: "c" },
      { authorId: "b", targetId: "a" },
      { authorId: "b", targetId: "c" },
      { authorId: "c", targetId: "a" },
      { authorId: "c", targetId: "b" },
      { authorId: "e", targetId: "f" },
      { authorId: "f", targetId: "e" },
    ]);
  });

  it.each([[2, 2], [3, 2], [5, 2], [7, 5], [30, 3]])("group scope: %i students × %i — equal load, no self-reviews, no repeats", (n, k) => {
    const ids = Array.from({ length: n }, (_, i) => `s${i}`);
    const pairs = groupPairs(ids, k);
    const each = Math.min(k, n - 1);
    expect(new Set(pairs.map((p) => `${p.authorId}>${p.targetId}`)).size).toBe(n * each);
    expect(pairs.every((p) => p.authorId !== p.targetId)).toBe(true);
    for (const id of ids) {
      expect(pairs.filter((p) => p.authorId === id)).toHaveLength(each);
      expect(pairs.filter((p) => p.targetId === id)).toHaveLength(each);
    }
  });

  it("group scope: nobody to review in a group of one or none", () => {
    expect(groupPairs(["a"], 2)).toEqual([]);
    expect(groupPairs([], 2)).toEqual([]);
  });
});

describe("peer-review: input and results", () => {
  it("needs all four scores, 1–5, and a real comment", () => {
    expect(reviewInput.safeParse({ scores: s(5), comment: "Отлично вёл встречи" }).success).toBe(true);
    expect(reviewInput.safeParse({ scores: { ...s(5), support: 6 }, comment: "Отлично вёл встречи" }).success).toBe(false);
    expect(reviewInput.safeParse({ scores: { contribution: 5 }, comment: "Отлично вёл встречи" }).success).toBe(false);
    expect(reviewInput.safeParse({ scores: s(5), comment: "  ок     " }).success).toBe(false);
  });

  it("rejects rules outside the agreed range; the default doesn't touch the rating", () => {
    expect(roundInput.parse({ title: "Спринт 1", scope: "team" })).toMatchObject({ anonymous: true, bonusPoints: 0, deadlineAt: null });
    expect(roundInput.safeParse({ title: "Спринт 1", scope: "team", bonusPoints: 11 }).success).toBe(false);
    expect(roundInput.safeParse({ title: "Спринт 1", scope: "course" }).success).toBe(false);
  });

  it("averages by criterion and overall", () => {
    expect(summarize([])).toBeNull();
    expect(summarize([{ ...s(5), support: 4 }, { ...s(4), support: 2 }])).toEqual({
      count: 2,
      average: 4.1, // (4.75 + 3.5) / 2 = 4.125
      byCriterion: { contribution: 4.5, reliability: 4.5, communication: 4.5, support: 3 },
    });
  });

  it("«Надёжное плечо» needs two reviews and 4.5", () => {
    expect(earnsBackbone(summarize([s(5)]))).toBe(false);
    expect(earnsBackbone(summarize([s(5), s(4)]))).toBe(true);
    expect(earnsBackbone(summarize([s(4), s(4)]))).toBe(false);
    expect(earnsBackbone(null)).toBe(false);
  });
});
