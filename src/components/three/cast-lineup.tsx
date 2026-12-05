"use client";
import { ContactShadows } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useState } from "react";
import type { Loadout } from "@/lib/voxel/accessories";
import { BREEDS, BREED_IDS } from "@/lib/voxel/cat";
import { usePrefersReducedMotion, VoxelLights } from "./cat-stage";
import { VoxelCat, type Emotion } from "./voxel-cat";

const NAMES: Record<string, string> = {
  kotlid: "Котлид", mainecoon: "Борис", siamese: "Сима", british: "Тим", bengal: "Рыжик", sphynx: "Ося", fold: "Фрося", persian: "Аркадий Палыч",
};

/** The whole cast in one canvas (one WebGL context), for QA and the landing's team scene. */
export function CastLineup({ equipped }: { equipped?: Loadout } = {}) {
  const reduced = usePrefersReducedMotion();
  const [emotion, setEmotion] = useState<Emotion>("idle");
  const [hop, setHop] = useState(0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {(["idle", "happy", "sad", "talking"] as const).map((e) => (
          <button key={e} type="button" aria-pressed={emotion === e} onClick={() => setEmotion(e)} className={emotion === e ? "btn-ink h-10 px-4" : "btn-line h-10 px-4"}>
            {{ idle: "Спокойно", happy: "Радость", sad: "Грусть", talking: "Говорит" }[e]}
          </button>
        ))}
        <button type="button" className="btn-line h-10 px-4" onClick={() => setHop((h) => h + 1)}>
          Прыжок
        </button>
      </div>
      <div className="relative h-[28rem] overflow-hidden rounded-[var(--radius-sheet)] bg-bath shadow-sheet">
        <Canvas flat dpr={[1, 2]} frameloop={reduced ? "demand" : "always"} camera={{ position: [0, 1.7, 11.5], fov: 30 }} onCreated={({ camera }) => camera.lookAt(0, 0.75, 0)}>
          <VoxelLights />
          {BREED_IDS.map((id, i) => {
            const x = (i - (BREED_IDS.length - 1) / 2) * 2.05;
            return <VoxelCat key={id} spec={{ breed: id }} equipped={equipped} emotion={emotion} hop={hop} still={reduced} position={[x, 0, 0]} rotation={[0, 0.5, 0]} />;
          })}
          <ContactShadows position={[0, 0, 0]} opacity={0.3} scale={16} blur={2.4} far={2} color="#1b2b66" />
        </Canvas>
      </div>
      <ul className="grid grid-cols-4 gap-2 text-sm sm:grid-cols-8">
        {BREED_IDS.map((id) => (
          <li key={id} className="text-center">
            <span className="block font-display text-base font-bold text-ink">{NAMES[id]}</span>
            <span className="text-ink-soft">{BREEDS[id].name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
