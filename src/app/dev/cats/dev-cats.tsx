"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { ACCESSORIES, ACCESSORY_KEYS, type Loadout } from "@/lib/voxel/accessories";

const CastLineup = dynamic(() => import("@/components/three/cast-lineup").then((m) => m.CastLineup), {
  ssr: false,
  loading: () => <div className="h-[28rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />,
});
const CatCreator = dynamic(() => import("@/components/three/cat-creator").then((m) => m.CatCreator), { ssr: false });

const PRESETS: { label: string; loadout: Loadout }[] = [
  { label: "Без вещей", loadout: {} },
  { label: "Кепка, очки, шарф, рюкзак, лента", loadout: { head: "cap", eyes: "glasses", neck: "scarf", back: "backpack", tail: "ribbon" } },
  { label: "Корона, тёмные очки, медаль, плащ, бубенчик", loadout: { head: "crown", eyes: "shades", neck: "medal", back: "cape", tail: "bell" } },
  { label: "Наушники, монокль, бант", loadout: { head: "headphones", eyes: "monocle", neck: "coral-bow" } },
  { label: "Колпак, бейдж", loadout: { head: "party-hat", neck: "lanyard" } },
];

export function DevCats() {
  const [loadout, setLoadout] = useState<Loadout>({});
  return (
    <div className="mt-8 flex flex-col gap-14">
      <section>
        <div className="mb-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" className="btn-line h-10 px-4" onClick={() => setLoadout(p.loadout)}>
              {p.label}
            </button>
          ))}
          {ACCESSORY_KEYS.map((k) => (
            <button key={k} type="button" className="btn-line h-10 px-3 text-sm" onClick={() => setLoadout({ [ACCESSORIES[k].slot]: k })}>
              {ACCESSORIES[k].title}
            </button>
          ))}
        </div>
        <CastLineup equipped={loadout} />
      </section>
      <section>
        <h2 className="font-display text-3xl font-bold text-ink-pool">Собери своего кота</h2>
        <div className="mt-6">
          <CatCreator onSave={(spec) => console.log("save", spec)} />
        </div>
      </section>
    </div>
  );
}
