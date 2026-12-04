import { describe, expect, it } from "vitest";
import { moduleContent, type ScenarioGraph } from "./schema";
import { m1 } from "./seed/m1";
import { m2 } from "./seed/m2";
import { validateModule, validateScenario } from "./validate";
import { enumerateEndings } from "@/domain/scenario";

describe.each([
  ["M1", m1],
  ["M2", m2],
])("seed %s", (_name, raw) => {
  const parsed = moduleContent.safeParse(raw);
  it("matches the content schema", () => {
    expect(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues, null, 2)).toBe(true);
  });
  const mod = parsed.data!;

  it("passes integrity validation", () => {
    expect(validateModule(mod)).toEqual([]);
  });

  it("makes every ending reachable, and the best one neither trivial nor a single path", () => {
    const dist = enumerateEndings(mod.scenario);
    const endings = mod.scenario.nodes.filter((n) => n.type === "ending").map((n) => n.id);
    for (const e of endings) expect(dist.get(e) ?? 0, `ending ${e} unreachable`).toBeGreaterThan(0);
    const total = [...dist.values()].reduce((s, v) => s + v, 0);
    const best = mod.scenario.nodes.find((n) => n.type === "ending" && n.stars === 3)!;
    const share = (dist.get(best.id) ?? 0) / total;
    expect(dist.get(best.id)).toBeGreaterThanOrEqual(3); // not a single lucky path
    expect(share).toBeLessThan(0.35); // but not the default outcome either
  });

  it("covers every quiz topic within one attempt", () => {
    const topics = new Set(mod.quiz.pool.map((q) => q.topic));
    expect(mod.quiz.perAttempt).toBeGreaterThanOrEqual(topics.size);
  });
});

describe("validateScenario", () => {
  const base: ScenarioGraph = {
    title: "t",
    start: "a",
    startMeters: { morale: 50, trust: 50, deadline: 50 },
    nodes: [
      { type: "narration", id: "a", text: "x", next: "b" },
      { type: "ending", id: "b", title: "end", text: "y", stars: 1 },
    ],
  };

  it("accepts a minimal valid graph", () => expect(validateScenario(base)).toEqual([]));

  it("reports dangling targets", () => {
    const g = { ...base, nodes: [{ type: "narration" as const, id: "a", text: "x", next: "zzz" }, base.nodes[1]] };
    expect(validateScenario(g).map((i) => i.message).join()).toMatch(/несуществующий узел «zzz»/);
  });

  it("reports unreachable nodes", () => {
    const g = { ...base, nodes: [...base.nodes, { type: "ending" as const, id: "orphan", title: "o", text: "o", stars: 2 as const }] };
    expect(validateScenario(g).map((i) => i.message).join()).toMatch(/«orphan» недостижим/);
  });

  it("reports cycles", () => {
    const g: ScenarioGraph = {
      ...base,
      nodes: [
        { type: "narration", id: "a", text: "x", next: "c" },
        { type: "choice", id: "c", text: "?", choices: [ { id: "back", text: "назад", effects: {}, next: "a" }, { id: "end", text: "конец", effects: {}, next: "b" } ] },
        base.nodes[1],
      ],
    };
    expect(validateScenario(g).map((i) => i.message).join()).toMatch(/Цикл/);
  });

  it("reports a missing ending and a missing start", () => {
    const g: ScenarioGraph = { ...base, start: "nope", nodes: [{ type: "narration", id: "a", text: "x", next: "a" }] };
    const msgs = validateScenario(g).map((i) => i.message).join();
    expect(msgs).toMatch(/нет ни одной концовки/);
    expect(msgs).toMatch(/Стартовый узел/);
  });
});
