import { describe, expect, it } from "vitest";
import { dueBy, figures, ofStudent, ofTeam, parsePeriod, timeline, type Facts, type TaskFact } from "./analytics";

const at = (s: string) => new Date(`${s}+03:00`);
const NOW = at("2026-12-10T12:00:00");
const date = (d: string) => new Date(`${d}T00:00:00Z`); // how a date field is stored
const task = (o: Partial<TaskFact>): TaskFact => ({ id: "t", teamId: "A", assigneeId: "anna", createdAt: at("2026-12-02T10:00:00"), deadline: null, doneAt: null, ...o });

// Hand-made events (FR-10: «показатели сверяются с тестовыми событиями»)
const FACTS: Facts = {
  tasks: [
    task({ id: "1", deadline: date("2026-12-05"), doneAt: at("2026-12-05T23:59:59") }), // last second of the deadline day: on time
    task({ id: "2", deadline: date("2026-12-05"), doneAt: at("2026-12-06T00:00:00") }), // a second later: late
    task({ id: "3", doneAt: at("2026-12-07T10:00:00") }), // done, no deadline: not in the share
    task({ id: "4", deadline: date("2026-12-09"), assigneeId: "boris" }), // open, overdue since midnight
    task({ id: "5", deadline: date("2026-12-10"), assigneeId: "boris" }), // open, due today: not overdue
    task({ id: "6", createdAt: at("2026-11-01T10:00:00"), doneAt: at("2026-11-03T10:00:00") }), // before the period
    task({ id: "7", teamId: "B", assigneeId: null }),
  ],
  messages: [
    { teamId: "A", userId: "anna", at: at("2026-12-01T00:00:00") },
    { teamId: "A", userId: "boris", at: at("2026-12-10T23:59:59") },
    { teamId: "A", userId: "boris", at: at("2026-11-30T23:59:59") }, // a second before the period
    { teamId: "B", userId: "vera", at: at("2026-12-03T10:00:00") },
  ],
  comments: [{ teamId: "A", userId: "anna", at: at("2026-12-03T10:00:00") }],
};
const DECEMBER = parsePeriod({ from: "2026-12-01", to: "2026-12-10" }).period;

describe("analytics: figures", () => {
  it("counts the whole group", () => {
    expect(figures(FACTS, DECEMBER, NOW)).toEqual({ created: 6, completed: 3, withDeadline: 2, onTime: 1, onTimePct: 50, open: 3, overdue: 1, messages: 3, comments: 1 });
  });

  it("narrows to a team and to a student", () => {
    expect(figures(ofTeam(FACTS, "B"), DECEMBER, NOW)).toMatchObject({ created: 1, completed: 0, onTimePct: null, open: 1, messages: 1, comments: 0 });
    expect(figures(ofStudent(FACTS, "boris"), DECEMBER, NOW)).toMatchObject({ completed: 0, open: 2, overdue: 1, messages: 1 });
  });

  it("an empty team gives zeros and no share, not NaN", () => {
    expect(figures({ tasks: [], messages: [], comments: [] }, DECEMBER, NOW)).toMatchObject({ completed: 0, onTimePct: null });
  });

  it("a deadline lasts until the end of its Moscow day", () => {
    expect(dueBy(date("2026-12-05"))).toEqual(at("2026-12-06T00:00:00"));
  });
});

describe("analytics: period", () => {
  it("takes inclusive Moscow days", () => {
    expect(DECEMBER).toEqual({ from: at("2026-12-01T00:00:00"), to: at("2026-12-11T00:00:00") });
  });
  it("defaults to the last 30 days, today included", () => {
    expect(parsePeriod({}, NOW)).toMatchObject({ preset: "30", period: { from: at("2026-11-11T00:00:00"), to: at("2026-12-11T00:00:00") } });
    expect(parsePeriod({ days: "7" }, NOW).period.from).toEqual(at("2026-12-04T00:00:00"));
    expect(parsePeriod({ days: "all" }, NOW).period).toEqual({ from: null, to: null });
  });
  it("uses Moscow's today just after its midnight", () => {
    expect(parsePeriod({ days: "7" }, at("2026-12-10T00:30:00")).period.to).toEqual(at("2026-12-11T00:00:00"));
  });
  it("swaps reversed dates and ignores junk from the address bar", () => {
    expect(parsePeriod({ from: "2026-12-10", to: "2026-12-01" }).period).toEqual(DECEMBER);
    for (const from of ["2026-02-31", "x", "2026-1-1", "'; drop table"]) expect(parsePeriod({ from }, NOW).preset).toBe("30");
  });
  it("accepts one open end", () => {
    expect(parsePeriod({ from: "2026-12-01" }).period).toEqual({ from: at("2026-12-01T00:00:00"), to: null });
  });
});

describe("analytics: timeline", () => {
  it("one bucket per day, empty days kept, totals equal the figures", () => {
    const { unit, buckets } = timeline(FACTS, DECEMBER, NOW);
    expect(unit).toBe("day");
    expect(buckets.map((b) => b.key)).toEqual(Array.from({ length: 10 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`));
    const f = figures(FACTS, DECEMBER, NOW);
    expect(buckets.reduce((s, b) => s + b.completed, 0)).toBe(f.completed);
    expect(buckets.reduce((s, b) => s + b.messages, 0)).toBe(f.messages);
    expect(buckets[4]).toMatchObject({ key: "2026-12-05", completed: 1 });
  });
  it("weeks from Monday for longer periods", () => {
    const { unit, buckets } = timeline(FACTS, parsePeriod({ days: "all" }).period, NOW);
    expect(unit).toBe("week");
    expect(buckets[0].key).toBe("2026-11-02"); // the Monday before the first event, Nov 3
    expect(buckets.reduce((s, b) => s + b.completed, 0)).toBe(4);
    expect(buckets.reduce((s, b) => s + b.messages, 0)).toBe(4);
  });
  it("survives having nothing to show", () => {
    expect(timeline({ tasks: [], messages: [], comments: [] }, { from: null, to: null }, NOW).buckets).toHaveLength(1);
  });
});
