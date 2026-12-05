"use client";
import dynamic from "next/dynamic";
import { ACCESSORIES, ACCESSORY_SLOTS, type Loadout } from "@/lib/voxel/accessories";
import type { CatSpec } from "@/lib/voxel/cat";

const CatStage = dynamic(() => import("@/components/three/cat-stage").then((m) => m.CatStage), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-bath" />,
});

export function loadoutTitles(loadout: Loadout) {
  return ACCESSORY_SLOTS.flatMap((s) => (loadout[s] ? [ACCESSORIES[loadout[s]].title] : []));
}

/** The student's own cat on a turntable, wearing a loadout. One WebGL canvas per page. */
export function CatPreview({ cat, loadout, hop, className = "" }: { cat: CatSpec; loadout: Loadout; hop?: number; className?: string }) {
  const worn = loadoutTitles(loadout);
  const label = `Твой кот${worn.length ? ` в вещах: ${worn.join(", ")}` : " без вещей"}. Потяни, чтобы повернуть`;
  return (
    <div className={`overflow-hidden bg-bath ${className}`} data-testid="cat-preview" data-loadout={worn.join(", ")}>
      <CatStage spec={cat} equipped={loadout} hop={hop} emotion="happy" label={label} className="size-full" />
    </div>
  );
}
