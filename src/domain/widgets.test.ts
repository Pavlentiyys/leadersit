import { describe, expect, it } from "vitest";
import { moduleContent, type TheoryBlock } from "@/content/schema";
import { m1 } from "@/content/seed/m1";
import { m2 } from "@/content/seed/m2";
import { gradeWidget } from "./widgets";

type W = Extract<TheoryBlock, { type: "widget" }>;
const widget = (mod: unknown, id: string) => moduleContent.parse(mod).theory.blocks.find((b) => b.id === id) as W;

describe("widget grading", () => {
  it("situational compass: all four cards right, one wrong", () => {
    const w = widget(m1, "compass");
    const right = { tim: { level: "D1", style: "S1" }, ryzhik: { level: "D2", style: "S2" }, sima: { level: "D3", style: "S3" }, boris: { level: "D4", style: "S4" } };
    expect(gradeWidget(w, { kind: "situational-compass", cards: right }).correct).toBe(true);
    const fb = gradeWidget(w, { kind: "situational-compass", cards: { ...right, sima: { level: "D3", style: "S1" } } });
    expect(fb.correct).toBe(false);
    expect(fb.items.find((i) => i.id === "sima")).toMatchObject({ ok: false, note: "Сима: здесь D3, значит подходит S3" });
  });

  it("SBI builder explains the trap that was picked", () => {
    const w = widget(m2, "sbi-builder");
    expect(gradeWidget(w, { kind: "sbi-builder", picks: { situation: "s-ok", behavior: "b-ok", impact: "i-ok" } }).correct).toBe(true);
    const fb = gradeWidget(w, { kind: "sbi-builder", picks: { situation: "s-ok", behavior: "b-trap2", impact: "i-ok" } });
    expect(fb.items.find((i) => i.id === "behavior")?.note).toMatch(/намерениях/);
  });

  it("quadrant sort names the right quadrant on mistakes", () => {
    const w = widget(m2, "candor-sort");
    const fb = gradeWidget(w, { kind: "quadrant-sort", placement: { a: "ruinous-empathy" } });
    expect(fb.correct).toBe(false);
    expect(fb.items.find((i) => i.id === "a")?.note).toBe("Это радикальная откровенность");
  });

  it("rejects a mismatched widget kind", () => {
    expect(gradeWidget(widget(m1, "compass"), { kind: "quadrant-sort", placement: {} }).correct).toBe(false);
  });
});
