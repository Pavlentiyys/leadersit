"use client";
import { EbruBath } from "@/components/ebru/ebru-bath";
import { SHEET_PALETTES } from "@/components/ebru/pigments";
import type { SheetStyle } from "@/lib/ebru/marble";

const MODULES: { n: number; title: string; palette: keyof typeof SHEET_PALETTES; style: SheetStyle; ready: boolean }[] = [
  { n: 1, title: "Стили и ситуационное лидерство", palette: "tide", style: "rings", ready: true },
  { n: 2, title: "1:1 и обратная связь", palette: "dusk", style: "combed", ready: true },
  { n: 3, title: "Мотивация и вовлечённость", palette: "saffron", style: "stone", ready: false },
  { n: 4, title: "Делегирование и доверие", palette: "glacier", style: "combed", ready: false },
  { n: 5, title: "Команда и психологическая безопасность", palette: "tide", style: "stone", ready: false },
  { n: 6, title: "Конфликты и переговоры", palette: "dusk", style: "rings", ready: false },
  { n: 7, title: "Решения и стейкхолдеры", palette: "glacier", style: "rings", ready: false },
  { n: 8, title: "Найм, онбординг, лидер-служитель", palette: "saffron", style: "combed", ready: false },
];

/** The course as a series of eight marbled sheets — one lifted from the bath per module. */
export function ModuleSheets() {
  return (
    <ol className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 lg:gap-5">
      {MODULES.map((m, i) => (
        <li
          key={m.n}
          className="w-[72%] shrink-0 snap-start sm:w-auto"
          style={{ transform: `rotate(${[-1.2, 0.8, -0.4, 1, 0.6, -1, 0.9, -0.6][i]}deg)` }}
        >
          <div className="rounded-[6px] bg-paper p-2.5 pb-4 shadow-sheet">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[3px]">
              <EbruBath
                seed={1000 + m.n * 37}
                palette={SHEET_PALETTES[m.palette]}
                style={m.style}
                className={`absolute inset-0 size-full ${m.ready ? "" : "opacity-55"}`}
                label={`Лист модуля ${m.n}`}
              />
            </div>
            <p className="mt-3 flex items-baseline gap-2 px-1">
              <span className="font-display text-2xl font-extrabold text-coral tnum">{m.n}</span>
              <span className="font-display text-lg leading-tight font-bold text-ink">{m.title}</span>
            </p>
            <p className="mt-1 px-1 text-sm text-ink-soft">{m.ready ? `Неделя ${m.n} · готов` : `Неделя ${m.n} · в ванне`}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
