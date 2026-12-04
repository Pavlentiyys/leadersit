import type { Meters, ScenarioGraph, ScenarioNode } from "@/content/schema";

export type RunState = {
  nodeId: string;
  meters: Meters;
  /** choice ids (or "continue") in the order taken — the irreversible record of the run */
  path: string[];
};

export class ScenarioError extends Error {}

const clamp = (v: number) => Math.max(0, Math.min(100, v));

function node(g: ScenarioGraph, id: string): ScenarioNode {
  const n = g.nodes.find((x) => x.id === id);
  if (!n) throw new ScenarioError(`Узел «${id}» не найден`);
  return n;
}

/** Routers are resolved by the server immediately; the player never stands on one. */
function settle(g: ScenarioGraph, s: RunState): RunState {
  let cur = s;
  for (let guard = 0; guard < 1000; guard++) {
    const n = node(g, cur.nodeId);
    if (n.type !== "router") return cur;
    const hit = n.branches.find((b) => b.when.every((c) => (c.op === ">=" ? cur.meters[c.meter] >= c.value : cur.meters[c.meter] <= c.value)));
    cur = { ...cur, nodeId: hit ? hit.next : n.otherwise };
  }
  throw new ScenarioError("Слишком длинная цепочка развилок");
}

export function startRun(g: ScenarioGraph): RunState {
  return settle(g, { nodeId: g.start, meters: { ...g.startMeters }, path: [] });
}

/** Apply one player action. `choiceId` for choice nodes, "continue" for narration. */
export function step(g: ScenarioGraph, s: RunState, action: string): RunState {
  const n = node(g, s.nodeId);
  if (n.type === "ending") throw new ScenarioError("Сценарий уже завершён");
  if (n.type === "narration") {
    if (action !== "continue") throw new ScenarioError("Здесь можно только продолжить");
    return settle(g, { ...s, nodeId: n.next, path: [...s.path, "continue"] });
  }
  if (n.type !== "choice") throw new ScenarioError("Неожиданный тип узла");
  const c = n.choices.find((x) => x.id === action);
  if (!c) throw new ScenarioError("Такого варианта в этой сцене нет");
  const meters = { ...s.meters };
  for (const [k, v] of Object.entries(c.effects) as [keyof Meters, number][]) meters[k] = clamp(meters[k] + v);
  return settle(g, { nodeId: c.next, meters, path: [...s.path, c.id] });
}

export function currentNode(g: ScenarioGraph, s: RunState) {
  return node(g, s.nodeId);
}

export function endingOf(g: ScenarioGraph, s: RunState) {
  const n = node(g, s.nodeId);
  return n.type === "ending" ? n : null;
}

/** Ending stars → scenario part of the module score. */
export const STAR_SCORE: Record<1 | 2 | 3, number> = { 3: 100, 2: 70, 1: 40 };

/** Every distinct play-through (for content QA): ending id → number of paths reaching it. */
export function enumerateEndings(g: ScenarioGraph, limit = 200_000): Map<string, number> {
  const out = new Map<string, number>();
  let count = 0;
  const walk = (s: RunState) => {
    if (++count > limit) throw new ScenarioError("Слишком много путей для перебора");
    const n = node(g, s.nodeId);
    if (n.type === "ending") return void out.set(n.id, (out.get(n.id) ?? 0) + 1);
    if (n.type === "narration") return walk(step(g, s, "continue"));
    if (n.type === "choice") for (const c of n.choices) walk(step(g, s, c.id));
  };
  walk(startRun(g));
  return out;
}
