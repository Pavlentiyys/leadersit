"use client";
import { ArrowCounterClockwise, Handshake, Heart, Hourglass } from "@phosphor-icons/react";
import { useRef, useState, type ComponentType } from "react";
import { EbruBath, type EbruBathHandle } from "@/components/ebru/ebru-bath";
import { PIGMENT, SHEET_PALETTES, type MeterId } from "@/components/ebru/pigments";

// Synthetic sample from module 1 («Первая неделя тимлидом»). In the real course effects
// never reach the browser; here they do, because this is a marketing demonstration.
const START: Record<MeterId, number> = { morale: 50, trust: 40, deadline: 50 };
const CHOICES: { id: string; text: string; effects: Partial<Record<MeterId, number>>; outcome: string }[] = [
  {
    id: "solo",
    text: "Возьму платежи сам — так быстрее",
    effects: { deadline: 5, morale: -5, trust: -5 },
    outcome: "Код пишется, а пул-реквесты копятся. Тим застрял, Борис молча наблюдает, как ты становишься узким местом.",
  },
  {
    id: "one-on-one",
    text: "Проведу 1:1 с каждым за два дня",
    effects: { trust: 10, deadline: -5 },
    outcome: "Выясняется: Тим не знает кодовую базу, Сима боится прода, а Борис обижен и хочет отвечать за архитектуру.",
  },
  {
    id: "process",
    text: "На стендапе объявлю новый процесс",
    effects: { morale: -10, trust: -5 },
    outcome: "Борис при всех: «А нас спросить?» Команда переглядывается. Первое впечатление уже не переиграть.",
  },
];

const METERS: { id: MeterId; label: string; color: string; Icon: ComponentType<{ size?: number; weight?: "fill" | "bold" }> }[] = [
  { id: "morale", label: "Мораль", color: PIGMENT.coral, Icon: Heart },
  { id: "trust", label: "Доверие", color: PIGMENT.ink, Icon: Handshake },
  { id: "deadline", label: "Сроки", color: PIGMENT.saffron, Icon: Hourglass },
];

export function ScenarioDemo() {
  const bath = useRef<EbruBathHandle>(null);
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [meters, setMeters] = useState(START);

  function choose(id: string) {
    if (picked) return;
    const c = CHOICES.find((x) => x.id === id)!;
    setPicked(id);
    setMeters((m) => {
      const next = { ...m };
      for (const [k, v] of Object.entries(c.effects) as [MeterId, number][]) next[k] = Math.max(0, Math.min(100, m[k] + v));
      return next;
    });
    // Each effect lands as a drop: gains in the meter's pigment, losses as bare paper pushing ink away.
    (Object.entries(c.effects) as [MeterId, number][]).forEach(([k, v], i) => {
      const color = v > 0 ? METERS.find((m) => m.id === k)!.color : PIGMENT.paper;
      setTimeout(() => bath.current?.drop(color, undefined, 0.06 + Math.abs(v) * 0.012), i * 260);
    });
  }

  function again() {
    setPicked(null);
    setMeters(START);
    setRound((r) => r + 1);
  }

  const chosen = CHOICES.find((c) => c.id === picked);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-10">
      <div className="rounded-[var(--radius-sheet)] bg-paper p-6 shadow-sheet sm:p-8">
        <p className="font-display text-2xl leading-snug text-ink sm:text-[1.75rem]">
          Понедельник. Тебя объявили лидом. Борис молчит, Тим сияет, Сима прячет глаза. Впереди — интеграция платежей.
        </p>
        <div className="mt-6 flex flex-col gap-2.5" role="group" aria-label="Варианты решения">
          {CHOICES.map((c, i) => {
            const isPicked = picked === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={!!picked && !isPicked}
                aria-pressed={isPicked}
                onClick={() => choose(c.id)}
                className={`group flex items-center gap-4 rounded-2xl border-[1.5px] px-4 py-3.5 text-left text-[1.05rem] font-medium transition-[background-color,border-color,opacity] ${
                  isPicked
                    ? "border-ink-pool bg-ink-pool text-on-ink"
                    : "border-ink-pool/25 bg-white/60 text-ink hover:border-ink-pool/60 disabled:opacity-40"
                }`}
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-full border-[1.5px] text-sm font-bold tnum ${
                    isPicked ? "border-on-ink/70" : "border-ink-pool/40 group-hover:border-ink-pool"
                  }`}
                >
                  {i + 1}
                </span>
                {c.text}
              </button>
            );
          })}
        </div>
        <div aria-live="polite" className="min-h-[5.5rem]">
          {chosen ? (
            <div className="mt-5">
              <p className="text-[1.05rem] leading-relaxed text-ink">{chosen.outcome}</p>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-soft">
                <span>В курсе этот выбор уже не отменить — он остаётся в узоре.</span>
                <button type="button" onClick={again} className="inline-flex items-center gap-1.5 font-semibold text-ink-pool underline">
                  <ArrowCounterClockwise size={16} weight="bold" /> Новый лист
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="relative aspect-[5/4] overflow-hidden rounded-[var(--radius-sheet)] shadow-sheet">
          <EbruBath
            key={round}
            ref={bath}
            seed={4100 + round}
            palette={SHEET_PALETTES.glacier}
            style="stone"
            className="absolute inset-0 size-full"
            label="Узор сцены: каждое решение падает в него каплей"
          />
        </div>
        <ul className="grid grid-cols-3 gap-2" aria-label="Состояние команды">
          {METERS.map(({ id, label, color, Icon }) => {
            const v = meters[id];
            const delta = v - START[id];
            return (
              <li key={id} className="rounded-2xl bg-paper px-3 py-3 shadow-sheet">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <span style={{ color }}>
                    <Icon size={18} weight="fill" />
                  </span>
                  {label}
                </span>
                <span className="mt-1 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold text-ink tnum">{v}</span>
                  {delta !== 0 ? (
                    <span className={`text-sm font-bold tnum ${delta > 0 ? "text-ok" : "text-danger"}`}>
                      {delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}
                    </span>
                  ) : null}
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink-pool/10">
                  <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${v}%`, background: color }} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
