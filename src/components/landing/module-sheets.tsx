import {
  ArrowsClockwise,
  CalendarCheck,
  ChatsCircle,
  Compass,
  Handshake,
  Kanban,
  Lifebuoy,
  ListChecks,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { CatBadge } from "@/components/cat-badge";
import { CURRICULUM } from "@/content/curriculum";
import type { BreedId } from "@/lib/voxel/cat";

/**
 * Each module's card shows who is in the scene and what it is about: the course cats
 * around the module's subject. Topics come from the course plan.
 */
const ART: { Icon: Icon; cats: BreedId[]; tint: string; ready: boolean }[] = [
  { Icon: Compass, cats: ["kotlid", "british", "bengal", "mainecoon"], tint: "bg-glacial/55", ready: true },
  { Icon: ChatsCircle, cats: ["kotlid", "siamese"], tint: "bg-saffron/30", ready: true },
  { Icon: ArrowsClockwise, cats: ["bengal", "british", "sphynx"], tint: "bg-coral/20", ready: false },
  { Icon: CalendarCheck, cats: ["kotlid", "fold", "mainecoon"], tint: "bg-tide/20", ready: false },
  { Icon: Lifebuoy, cats: ["kotlid", "british"], tint: "bg-saffron/30", ready: false },
  { Icon: Kanban, cats: ["sphynx", "siamese", "bengal"], tint: "bg-glacial/55", ready: false },
  { Icon: ListChecks, cats: ["fold", "persian"], tint: "bg-tide/20", ready: false },
  { Icon: Handshake, cats: ["bengal", "mainecoon", "kotlid"], tint: "bg-coral/20", ready: false },
];

const MODULES = CURRICULUM.map((m, i) => ({ n: m.order, title: m.title, ...ART[i % ART.length] }));

function ModuleArt({ Icon, cats, tint, title }: { Icon: Icon; cats: BreedId[]; tint: string; title: string }) {
  return (
    <div className={`relative flex size-full items-end p-4 ${tint}`} role="img" aria-label={`Модуль «${title}»`}>
      <span className="absolute top-4 right-4 grid size-[36%] place-items-center rounded-full bg-paper shadow-sheet">
        <Icon weight="duotone" className="size-[56%] text-ink-pool" aria-hidden="true" />
      </span>
      <span className="relative flex w-full items-end -space-x-[4%]">
        {cats.map((b, i) => (
          <CatBadge
            key={b}
            spec={{ breed: b }}
            size={120}
            className={`h-auto rounded-[12px] shadow-sheet ring-2 ring-paper ${i === 0 ? (cats.length > 3 ? "w-[31%]" : "w-[38%]") : cats.length > 3 ? "w-[24%]" : "w-[28%]"}`}
          />
        ))}
      </span>
    </div>
  );
}

/** The course as eight weekly modules: each card names its topic and shows the scene. */
export function ModuleSheets() {
  return (
    <ol className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 lg:gap-5">
      {MODULES.map((m) => (
        <li key={m.n} className="w-[72%] shrink-0 snap-start sm:w-auto">
          <div className="flex h-full flex-col rounded-[var(--radius-sheet)] bg-paper p-2.5 pb-4 shadow-sheet">
            <div className={`relative aspect-[4/3] overflow-hidden rounded-[12px] ${m.ready ? "" : "saturate-[0.6]"}`}>
              <ModuleArt Icon={m.Icon} cats={m.cats} tint={m.tint} title={m.title} />
            </div>
            <p className="mt-3 flex items-baseline gap-2 px-1">
              <span className="font-display text-2xl font-extrabold text-coral tnum">{m.n}</span>
              <span className="font-display text-lg leading-tight font-bold text-ink">{m.title}</span>
            </p>
            <p className="mt-auto px-1 pt-1 text-sm text-ink-soft">Неделя {m.n}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
