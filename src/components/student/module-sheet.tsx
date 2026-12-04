import { LockSimple } from "@phosphor-icons/react/dist/ssr";
import type { ModuleCard } from "@/server/services/attempts";
import { SheetThumb } from "./sheet-thumb";

const dateFmt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });

export function ModuleSheet({ module: m }: { module: ModuleCard }) {
  const open = m.access.state === "open";
  const status = !open
    ? m.access.state === "locked-date"
      ? `Откроется ${dateFmt.format(m.access.opensAt)}`
      : `Сначала пройди модуль ${m.access.state === "locked-previous" ? m.access.previousOrder : ""}`
    : m.inProgress
      ? "Попытка в процессе"
      : m.best !== null
        ? `Лучший балл ${m.best} · попыток ${Math.min(m.gradedUsed, 3)} из 3`
        : "Открыт";
  return (
    <article className={`rounded-[6px] bg-paper p-2.5 pb-4 shadow-sheet ${open ? "" : "opacity-75"}`}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[3px]">
        <SheetThumb seed={1000 + m.order * 37} order={m.order} dim={!open} />
        {!open ? (
          <span className="absolute inset-0 grid place-items-center bg-paper/45">
            <span className="grid size-12 place-items-center rounded-full bg-paper shadow-sheet text-ink-pool">
              <LockSimple size={22} weight="bold" />
            </span>
          </span>
        ) : null}
      </div>
      <h2 className="mt-3 flex items-baseline gap-2 px-1">
        <span className="font-display text-2xl font-extrabold text-coral tnum">{m.order}</span>
        <span className="font-display text-lg leading-tight font-bold text-ink">{m.title}</span>
      </h2>
      <p className="mt-1 px-1 text-sm text-ink-soft">{status}</p>
      {m.deadline && open ? <p className="px-1 text-sm text-ink-soft">Зачётные попытки до {dateFmt.format(m.deadline)}</p> : null}
    </article>
  );
}
