import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { IslandMap } from "@/components/student/island-map";
import { Reveal } from "@/components/motion";
import { ModuleSheet, PlannedSheet } from "@/components/student/module-sheet";
import { buildIslands, catIsland, type Island } from "@/domain/map";
import { requireUser } from "@/server/dal/session";
import { listModules, type ModuleCard } from "@/server/services/attempts";
import { getCat } from "@/server/services/cats";
import { getLoadout } from "@/server/services/shop";

export const metadata: Metadata = { title: "Карта курса" };

export default function MapPage() {
  return (
    <Reveal as="main" className="mx-auto w-full max-w-[90rem] px-5 py-10 sm:px-8 lg:px-12">
      <h1 data-reveal className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Курс «Лидерство в IT»</h1>
      <p data-reveal className="mt-3 max-w-2xl text-lg text-ink">Модули открываются по порядку и по датам твоей группы. В каждом — теория, сцена с командой и квиз.</p>
      <Suspense fallback={<div className="mt-10 h-80 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <ModuleMap />
      </Suspense>
    </Reveal>
  );
}

async function ModuleMap() {
  const user = await requireUser(["student"]);
  const cat = await getCat(user.id);
  if (!cat) redirect("/onboarding/cat"); // first visit: meet your cat
  const [mods, loadout] = await Promise.all([listModules(user.id), getLoadout(user.id)]);
  if (mods.length === 0) {
    return <p className="mt-10 text-ink-soft">Модули ещё не опубликованы. Загляни позже.</p>;
  }
  // locks come from listModules (the server); the map only draws them
  const islands = buildIslands(mods);
  return (
    <Reveal>
      <IslandMap islands={islands} catIndex={catIsland(islands, mods)} cat={cat} loadout={loadout} grid={<ModuleGrid mods={mods} planned={islands.filter((i) => i.state === "soon")} />} />
    </Reveal>
  );
}

/** T0 / «2D-вид»: the module sheets as a grid, then the planned topics not published yet. */
function ModuleGrid({ mods, planned }: { mods: ModuleCard[]; planned: Island[] }) {
  return (
    <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {mods.map((m) => (
        <li key={m.slug}>
          {m.access.state === "open" ? (
            <Link href={`/m/${m.slug}`} aria-label={`Модуль ${m.order}: ${m.title}`} className="block rounded-[8px] transition-transform hover:-translate-y-0.5">
              <ModuleSheet module={m} />
            </Link>
          ) : (
            <ModuleSheet module={m} />
          )}
        </li>
      ))}
      {planned.map((p) => (
        <li key={`planned-${p.slot}`}>
          <PlannedSheet order={p.slot} title={p.title} />
        </li>
      ))}
    </ol>
  );
}
