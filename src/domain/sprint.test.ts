import { describe, expect, it } from "vitest";
import { ceremoniesInput, closeProblems, planningInput, sprintDays, sprintProgress, startProblems, velocity } from "./sprint";

const plan = (over: Record<string, unknown> = {}) => ({ name: "Спринт 1", startsAt: "2026-12-01", endsAt: "2026-12-14", ...over });

describe("FR-13 sprint planning input", () => {
  it("accepts a two-week sprint and fills the defaults", () => {
    const v = planningInput.parse(plan());
    expect(v.goal).toBe("");
    expect(v.scrumMasterId).toBeNull();
    expect(sprintDays(v.startsAt, v.endsAt)).toBe(14);
  });
  it("refuses a sprint that ends before it starts", () => {
    const r = planningInput.safeParse(plan({ endsAt: "2026-11-30" }));
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toMatch(/раньше/);
  });
  it("refuses a sprint longer than four weeks", () => {
    expect(planningInput.safeParse(plan({ endsAt: "2026-12-28" })).success).toBe(true);
    expect(planningInput.safeParse(plan({ endsAt: "2026-12-29" })).error?.issues[0].message).toMatch(/28 дней/);
  });
  it("needs a name", () => {
    expect(planningInput.safeParse(plan({ name: "  " })).success).toBe(false);
  });
  it("a one-day sprint is one day", () => {
    expect(sprintDays(new Date("2026-12-01"), new Date("2026-12-01"))).toBe(1);
  });
});

describe("FR-13 ceremonies", () => {
  it("can't close without a review and a retrospective", () => {
    expect(closeProblems(ceremoniesInput.parse({}))).toHaveLength(2);
  });
  it("closes with a review and any part of the retro", () => {
    expect(closeProblems(ceremoniesInput.parse({ reviewNotes: "Показали прототип, приняли 4 из 5 задач.", retroActions: "Начинать планирование раньше" }))).toEqual([]);
  });
  it("a one-word review is not a review", () => {
    expect(closeProblems(ceremoniesInput.parse({ reviewNotes: "ок", retroWell: "всё" }))).toHaveLength(1);
  });
  it("can't start an empty sprint", () => {
    expect(startProblems(0)).toHaveLength(1);
    expect(startProblems(3)).toEqual([]);
  });
});

describe("FR-13 progress and velocity", () => {
  it("counts done tasks", () => {
    expect(sprintProgress(["done", "review", "done", "todo"])).toEqual({ total: 4, done: 2, percent: 50 });
    expect(sprintProgress([])).toEqual({ total: 0, done: 0, percent: 0 });
  });
  it("velocity is the mean of completed tasks over closed sprints", () => {
    expect(velocity([])).toBeNull();
    expect(velocity([{ completed: 4 }, { completed: 5 }, { completed: 5 }])).toBe(4.7);
  });
});
