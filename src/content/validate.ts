import type { ModuleContent, ScenarioGraph, ScenarioNode } from "./schema";

export type Issue = { path: string; message: string };

function nextIds(n: ScenarioNode): string[] {
  switch (n.type) {
    case "choice":
      return n.choices.map((c) => c.next);
    case "narration":
      return [n.next];
    case "router":
      return [...n.branches.map((b) => b.next), n.otherwise];
    case "ending":
      return [];
  }
}

/**
 * Structural checks for a scenario graph: dangling targets, duplicate ids, unreachable nodes,
 * dead ends, cycles and missing endings. Shared by publish and the (v1.1) visual editor.
 */
export function validateScenario(g: ScenarioGraph): Issue[] {
  const issues: Issue[] = [];
  const byId = new Map<string, ScenarioNode>();
  for (const n of g.nodes) {
    if (byId.has(n.id)) issues.push({ path: `scenario.nodes.${n.id}`, message: `Повторяющийся id узла «${n.id}»` });
    byId.set(n.id, n);
  }
  if (!byId.has(g.start)) issues.push({ path: "scenario.start", message: `Стартовый узел «${g.start}» не найден` });

  for (const n of g.nodes) {
    for (const t of nextIds(n)) {
      if (!byId.has(t)) issues.push({ path: `scenario.nodes.${n.id}`, message: `Ссылка на несуществующий узел «${t}»` });
    }
    if (n.type === "choice") {
      const ids = new Set<string>();
      for (const c of n.choices) {
        if (ids.has(c.id)) issues.push({ path: `scenario.nodes.${n.id}`, message: `Повторяющийся id варианта «${c.id}»` });
        ids.add(c.id);
      }
    }
  }
  if (!g.nodes.some((n) => n.type === "ending")) issues.push({ path: "scenario", message: "В сценарии нет ни одной концовки" });
  if (issues.length) return issues; // traversal below assumes a well-formed graph

  // reachability + cycle detection (iterative DFS with colours)
  const WHITE = 0, GREY = 1, BLACK = 2;
  const colour = new Map<string, number>(g.nodes.map((n) => [n.id, WHITE]));
  const stack: { id: string; i: number }[] = [{ id: g.start, i: 0 }];
  colour.set(g.start, GREY);
  while (stack.length) {
    const top = stack[stack.length - 1];
    const outs = nextIds(byId.get(top.id)!);
    if (top.i < outs.length) {
      const t = outs[top.i++];
      const c = colour.get(t);
      if (c === GREY) issues.push({ path: `scenario.nodes.${top.id}`, message: `Цикл: «${top.id}» ведёт обратно в «${t}»` });
      else if (c === WHITE) {
        colour.set(t, GREY);
        stack.push({ id: t, i: 0 });
      }
    } else {
      colour.set(top.id, BLACK);
      stack.pop();
    }
  }
  for (const [nid, c] of colour) {
    if (c === WHITE) issues.push({ path: `scenario.nodes.${nid}`, message: `Узел «${nid}» недостижим из старта` });
  }
  return issues;
}

/** Whole-module integrity beyond the zod shape: answer keys point at real options, pool is large enough. */
export function validateModule(m: ModuleContent): Issue[] {
  const issues: Issue[] = [...validateScenario(m.scenario)];

  const blockIds = new Set<string>();
  m.theory.blocks.forEach((b, i) => {
    if (blockIds.has(b.id)) issues.push({ path: `theory.blocks.${i}`, message: `Повторяющийся id блока «${b.id}»` });
    blockIds.add(b.id);
    if (b.type === "question" && !b.options.some((o) => o.id === b.correct)) {
      issues.push({ path: `theory.blocks.${b.id}`, message: "Правильный ответ мини-вопроса не совпадает ни с одним вариантом" });
    }
  });

  const qIds = new Set<string>();
  for (const q of m.quiz.pool) {
    const p = `quiz.pool.${q.id}`;
    if (qIds.has(q.id)) issues.push({ path: p, message: `Повторяющийся id вопроса «${q.id}»` });
    qIds.add(q.id);
    if (q.type === "single" && !q.options.some((o) => o.id === q.correct)) issues.push({ path: p, message: "Правильный ответ не среди вариантов" });
    if (q.type === "multi") {
      const opts = new Set(q.options.map((o) => o.id));
      if (q.correct.some((c) => !opts.has(c))) issues.push({ path: p, message: "Правильные ответы не среди вариантов" });
      if (q.correct.length >= q.options.length) issues.push({ path: p, message: "Нужен хотя бы один неверный вариант" });
    }
    if (q.type === "match") {
      const l = new Set(q.left.map((o) => o.id));
      const r = new Set(q.right.map((o) => o.id));
      if (Object.keys(q.pairs).length !== l.size) issues.push({ path: p, message: "Каждому элементу слева нужна пара" });
      for (const [a, b] of Object.entries(q.pairs)) if (!l.has(a) || !r.has(b)) issues.push({ path: p, message: `Пара ${a}→${b} ссылается на несуществующий элемент` });
    }
  }
  if (m.quiz.perAttempt > m.quiz.pool.length) issues.push({ path: "quiz.perAttempt", message: "В пуле меньше вопросов, чем выдаётся за попытку" });
  return issues;
}
