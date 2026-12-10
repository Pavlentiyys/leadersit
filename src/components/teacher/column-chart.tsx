"use client";
import { useId, useState } from "react";

type Point = { key: string; label: string; value: number };

/** Round axis maximum with whole-number halves: 0 / 2 / 4, 0 / 10 / 20… */
function niceMax(max: number) {
  if (max <= 2) return 2;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const k of [1, 2, 4, 5, 10]) if (k * step >= max && (k * step) % 2 === 0) return k * step;
  return 10 * step;
}

/**
 * One series as columns, one hue. Hovering, tapping or focusing a column shows its value; the same
 * numbers sit in the table under the chart, so nothing depends on the pointer.
 */
export function ColumnChart({ title, points, unit }: { title: string; points: Point[]; unit: (n: number) => string }) {
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  const max = niceMax(Math.max(...points.map((p) => p.value)));
  const total = points.reduce((s, p) => s + p.value, 0);
  const on = active === null ? null : points[active];
  const ends = points.length === 1 ? [points[0]] : [points[0], points[points.length - 1]];

  return (
    <figure aria-labelledby={titleId} className="min-w-0 rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span id={titleId} className="font-semibold text-ink">
          {title}
        </span>
        <span className="shrink-0 text-sm text-ink-soft" aria-live="polite">
          {on ? (
            <>
              <b className="text-ink">{unit(on.value)}</b> · {on.label}
            </>
          ) : (
            `всего ${unit(total)}`
          )}
        </span>
      </figcaption>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div className="flex h-40 flex-col justify-between text-right text-xs leading-none text-ink-soft tnum" aria-hidden="true">
          <span>{max}</span>
          <span>{max / 2}</span>
          <span>0</span>
        </div>
        <div className="relative h-40">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="block h-px bg-ink-pool/12" />
            ))}
          </div>
          <div className="absolute inset-0 flex gap-[2px]" onPointerLeave={() => setActive(null)}>
            {points.map((p, i) => (
              <button
                key={p.key}
                type="button"
                className="group flex h-full min-w-0 flex-1 items-end justify-center"
                aria-label={`${p.label}: ${unit(p.value)}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              >
                <span className={`block w-full max-w-6 rounded-t-[4px] transition-colors ${active === i ? "bg-ink-pool" : "bg-tide"}`} style={{ height: `${(p.value / max) * 100}%` }} />
              </button>
            ))}
          </div>
        </div>
        <span />
        <div className="mt-2 flex justify-between text-xs text-ink-soft" aria-hidden="true">
          {ends.map((p) => (
            <span key={p.key}>{p.label}</span>
          ))}
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-ink-pool underline">Таблицей</summary>
        <div className="mt-2 max-h-56 overflow-y-auto">
          <table className="w-full text-left">
            <tbody>
              {points.map((p) => (
                <tr key={p.key} className="border-b border-ink-pool/8 last:border-0">
                  <th scope="row" className="py-1 font-normal text-ink">
                    {p.label}
                  </th>
                  <td className="py-1 text-right font-semibold text-ink tnum">{p.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** The two activity charts. A client component so the word forms can travel with it. */
export function ActivityCharts({ unit, buckets }: { unit: "day" | "week"; buckets: { key: string; label: string; completed: number; messages: number }[] }) {
  const per = unit === "day" ? "по дням" : "по неделям";
  const rules = new Intl.PluralRules("ru-RU");
  const count = (one: string, few: string, many: string) => (n: number) => `${n} ${{ one, few, many }[rules.select(n) as "one" | "few" | "many"] ?? many}`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ColumnChart title={`Завершённые задачи ${per}`} points={buckets.map((b) => ({ key: b.key, label: b.label, value: b.completed }))} unit={count("задача", "задачи", "задач")} />
      <ColumnChart title={`Сообщения в чате ${per}`} points={buckets.map((b) => ({ key: b.key, label: b.label, value: b.messages }))} unit={count("сообщение", "сообщения", "сообщений")} />
    </div>
  );
}
