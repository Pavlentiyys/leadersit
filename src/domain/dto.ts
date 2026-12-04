/**
 * Client projections of module content. The ONLY shapes allowed to cross to the browser for a
 * graded attempt: no effects, no next-node targets, no answer keys, no explanations.
 * Guarded by src/domain/dto.test.ts, which deep-scans every projection for forbidden keys.
 */
import type { Meters, QuizQuestion, ScenarioNode, TheoryBlock } from "@/content/schema";
import { optionSeed } from "./quiz";
import { shuffled } from "./random";

export const FORBIDDEN_KEYS = ["correct", "effects", "next", "otherwise", "branches", "pairs", "explanation", "config", "stars"] as const;

export type ScenarioNodeDTO =
  | { type: "choice"; id: string; speaker?: string; text: string; choices: { id: string; text: string }[] }
  | { type: "narration"; id: string; speaker?: string; text: string }
  | { type: "ending"; id: string; title: string; text: string; rating: 1 | 2 | 3 };

export function scenarioNodeDTO(n: ScenarioNode): ScenarioNodeDTO {
  switch (n.type) {
    case "choice":
      return { type: "choice", id: n.id, speaker: n.speaker, text: n.text, choices: n.choices.map((c) => ({ id: c.id, text: c.text })) };
    case "narration":
      return { type: "narration", id: n.id, speaker: n.speaker, text: n.text };
    case "ending":
      // the ending is revealed only once reached, so its rating may be shown
      return { type: "ending", id: n.id, title: n.title, text: n.text, rating: n.stars };
    case "router":
      throw new Error("Routers are resolved server-side and never sent to the client");
  }
}

export type ScenarioStepDTO = { node: ScenarioNodeDTO; meters: Meters; step: number };

export type QuizQuestionDTO =
  | { type: "single" | "multi"; id: string; prompt: string; options: { id: string; text: string }[] }
  | { type: "truefalse"; id: string; prompt: string }
  | { type: "match"; id: string; prompt: string; left: { id: string; text: string }[]; right: { id: string; text: string }[] };

export function quizQuestionDTO(q: QuizQuestion, attemptSeed: number): QuizQuestionDTO {
  const s = optionSeed(attemptSeed, q.id);
  switch (q.type) {
    case "single":
    case "multi":
      return { type: q.type, id: q.id, prompt: q.prompt, options: shuffled(q.options, s).map(({ id, text }) => ({ id, text })) };
    case "truefalse":
      return { type: "truefalse", id: q.id, prompt: q.prompt };
    case "match":
      return {
        type: "match",
        id: q.id,
        prompt: q.prompt,
        left: q.left.map(({ id, text }) => ({ id, text })),
        right: shuffled(q.right, s).map(({ id, text }) => ({ id, text })),
      };
  }
}

export type TheoryBlockDTO =
  | { type: "text"; id: string; title?: string; body: string }
  | { type: "tip"; id: string; body: string }
  | { type: "question"; id: string; prompt: string; options: { id: string; text: string }[] }
  | { type: "widget"; id: string; kind: string; title: string; publicConfig: Record<string, unknown> };

/** Widgets declare which config keys are safe to show (e.g. the cards, never the answer key). */
const WIDGET_PUBLIC_KEYS: Record<string, string[]> = {
  "situational-compass": ["cards", "levels", "styles"],
  "sbi-builder": ["fragments", "slots"],
  "quadrant-sort": ["items", "quadrants"],
};

export function theoryBlockDTO(b: TheoryBlock): TheoryBlockDTO {
  switch (b.type) {
    case "text":
      return { type: "text", id: b.id, title: b.title, body: b.body };
    case "tip":
      return { type: "tip", id: b.id, body: b.body };
    case "question":
      return { type: "question", id: b.id, prompt: b.prompt, options: b.options.map(({ id, text }) => ({ id, text })) };
    case "widget": {
      const publicConfig: Record<string, unknown> = {};
      for (const k of WIDGET_PUBLIC_KEYS[b.kind] ?? []) if (k in b.config) publicConfig[k] = stripKeys(b.config[k]);
      return { type: "widget", id: b.id, kind: b.kind, title: b.title, publicConfig };
    }
  }
}

/** Remove answer-ish keys from nested public widget data (e.g. a card's `level`). */
function stripKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripKeys);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) if (!["answer", "level", "style", "quadrant", "trap", "why", ...FORBIDDEN_KEYS].includes(k)) out[k] = stripKeys(val);
    return out;
  }
  return v;
}

/** Deep scan used by tests (and usable as a runtime assertion in dev). */
export function findForbiddenKeys(value: unknown, path = "$"): string[] {
  const hits: string[] = [];
  if (Array.isArray(value)) value.forEach((v, i) => hits.push(...findForbiddenKeys(v, `${path}[${i}]`)));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if ((FORBIDDEN_KEYS as readonly string[]).includes(k)) hits.push(`${path}.${k}`);
      hits.push(...findForbiddenKeys(v, `${path}.${k}`));
    }
  }
  return hits;
}
