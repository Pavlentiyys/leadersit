/**
 * Server-side grading of interactive theory widgets. The answer keys live in the widget config
 * (never sent to the client). Each grader returns overall correctness plus per-item feedback.
 */
import { z } from "zod";
import type { TheoryBlock } from "@/content/schema";

type Widget = Extract<TheoryBlock, { type: "widget" }>;

export const widgetAnswer = z.union([
  z.object({ kind: z.literal("situational-compass"), cards: z.record(z.string(), z.object({ level: z.string(), style: z.string() })) }),
  z.object({ kind: z.literal("sbi-builder"), picks: z.object({ situation: z.string(), behavior: z.string(), impact: z.string() }) }),
  z.object({ kind: z.literal("quadrant-sort"), placement: z.record(z.string(), z.string()) }),
]);
export type WidgetAnswer = z.infer<typeof widgetAnswer>;

export type WidgetFeedback = { correct: boolean; items: { id: string; ok: boolean; note?: string }[] };

const compassConfig = z.object({ cards: z.array(z.object({ id: z.string(), name: z.string(), level: z.string(), style: z.string() })) });
const sbiConfig = z.object({
  fragments: z.array(z.object({ id: z.string(), slot: z.string(), text: z.string(), trap: z.boolean().optional(), why: z.string().optional() })),
  answer: z.object({ situation: z.string(), behavior: z.string(), impact: z.string() }),
});
const sortConfig = z.object({ items: z.array(z.object({ id: z.string(), text: z.string(), quadrant: z.string() })) });

const QUADRANT_NAMES: Record<string, string> = {
  "radical-candor": "радикальная откровенность",
  "ruinous-empathy": "разрушительная эмпатия",
  "obnoxious-aggression": "агрессивная прямота",
  "manipulative-insincerity": "манипулятивная неискренность",
};

export function gradeWidget(block: Widget, answer: WidgetAnswer): WidgetFeedback {
  if (block.kind !== answer.kind) return { correct: false, items: [] };
  switch (answer.kind) {
    case "situational-compass": {
      const cfg = compassConfig.parse(block.config);
      const items = cfg.cards.map((c) => {
        const a = answer.cards[c.id];
        const levelOk = a?.level === c.level;
        const styleOk = a?.style === c.style;
        return {
          id: c.id,
          ok: levelOk && styleOk,
          note: levelOk && styleOk ? `${c.name}: ${c.level} → ${c.style}` : `${c.name}: здесь ${c.level}, значит подходит ${c.style}`,
        };
      });
      return { correct: items.every((i) => i.ok), items };
    }
    case "sbi-builder": {
      const cfg = sbiConfig.parse(block.config);
      const items = (["situation", "behavior", "impact"] as const).map((slot) => {
        const picked = cfg.fragments.find((f) => f.id === answer.picks[slot]);
        const ok = answer.picks[slot] === cfg.answer[slot];
        return { id: slot, ok, note: ok ? undefined : picked?.trap ? picked.why : "Этот фрагмент не подходит для этой части фразы" };
      });
      return { correct: items.every((i) => i.ok), items };
    }
    case "quadrant-sort": {
      const cfg = sortConfig.parse(block.config);
      const items = cfg.items.map((it) => {
        const ok = answer.placement[it.id] === it.quadrant;
        return { id: it.id, ok, note: ok ? undefined : `Это ${QUADRANT_NAMES[it.quadrant] ?? it.quadrant}` };
      });
      return { correct: items.every((i) => i.ok), items };
    }
  }
}
