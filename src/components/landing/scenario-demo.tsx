"use client";
import { ArrowCounterClockwise, Handshake, Heart, Hourglass } from "@phosphor-icons/react";
import { useState, type ComponentType } from "react";

// Synthetic sample from module 1. In the real course the effects of a choice never reach
// the browser before it is made; here they do, because this is a demonstration.
type MeterId = "morale" | "trust" | "deadline";
const START: Record<MeterId, number> = { morale: 50, trust: 40, deadline: 50 };
const CHOICES: { id: string; text: string; effects: Partial<Record<MeterId, number>>; outcome: string }[] = [
  {
    id: "solo",
    text: "Возьму платежи сам, так быстрее",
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

// one colour per meter, everywhere in the product: Мораль coral, Доверие ink, Сроки saffron
const METERS: { id: MeterId; label: string; bar: string; Icon: ComponentType<{ size?: number; weight?: "fill" | "bold"; className?: string }> }[] = [
  { id: "morale", label: "Мораль", bar: "bg-coral", Icon: Heart },
  { id: "trust", label: "Доверие", bar: "bg-ink-pool", Icon: Handshake },
  { id: "deadline", label: "Сроки", bar: "bg-saffron", Icon: Hourglass },
];

export function ScenarioDemo() {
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
  }

  function again() {
    setPicked(null);
    setMeters(START);
  }

  const chosen = CHOICES.find((c) => c.id === picked);

  return (
    <div className="grid overflow-hidden rounded-[var(--radius-sheet)] bg-paper shadow-sheet lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
      <div className="p-6 sm:p-9">
        <p className="font-display text-2xl leading-snug text-ink sm:text-[1.75rem]">
          Понедельник. Тебя объявили лидом. Борис молчит, Тим сияет, Сима прячет глаза. Впереди интеграция платежей.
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
                className={`group flex items-center gap-4 rounded-2xl border-[1.5px] px-4 py-3.5 text-left text-[1.05rem] font-medium transition-[background-color,border-color,opacity,transform] active:scale-[0.99] ${
                  isPicked ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/25 bg-white/60 text-ink hover:border-ink-pool/60 disabled:opacity-40"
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
                <span>В курсе этот выбор уже не отменить.</span>
                <button type="button" onClick={again} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink-pool underline">
                  <ArrowCounterClockwise size={16} weight="bold" /> Сыграть ещё раз
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-5 text-sm text-ink-soft">Выбери вариант: шкалы команды изменятся сразу.</p>
          )}
        </div>
      </div>

      <div className="flex flex-col justify-center gap-6 border-t border-ink-pool/10 bg-bath p-6 sm:p-9 lg:border-t-0 lg:border-l">
        <p className="font-display text-xl font-bold text-ink-pool">Состояние команды</p>
        <ul className="grid gap-5" aria-label="Состояние команды">
          {METERS.map(({ id, label, bar, Icon }) => {
            const v = meters[id];
            const delta = v - START[id];
            return (
              <li key={id}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="flex items-center gap-2 font-semibold text-ink">
                    <Icon size={20} weight="fill" className="text-ink-pool" />
                    {label}
                  </span>
                  <span className="flex items-baseline gap-2">
                    {delta !== 0 ? (
                      <span className={`text-sm font-bold tnum ${delta > 0 ? "text-ok" : "text-danger"}`}>{delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}</span>
                    ) : null}
                    <span className="font-display text-3xl font-bold text-ink tnum">{v}</span>
                  </span>
                </span>
                <span className="mt-2 block h-2 overflow-hidden rounded-full bg-ink-pool/10">
                  <span className={`block h-full rounded-full ${bar} transition-[width] duration-700 ease-[var(--ease-out)]`} style={{ width: `${v}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
