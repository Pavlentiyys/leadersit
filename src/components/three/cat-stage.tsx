"use client";
import { ContactShadows, PresentationControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useState, type ReactNode } from "react";
import type { Loadout } from "@/lib/voxel/accessories";
import type { CatSpec } from "@/lib/voxel/cat";
import { VoxelCat, type Emotion } from "./voxel-cat";

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** Shared lighting for every voxel scene: soft sky fill + one warm key, no shadow maps. */
export function VoxelLights() {
  return (
    <>
      <hemisphereLight args={["#f6f2ea", "#3c6bb3", 1.6]} />
      <directionalLight position={[3, 5, 4]} intensity={1.6} color="#fff4e0" />
    </>
  );
}

/** A single cat on a turntable (wardrobe, onboarding). Drag to turn it. */
export function CatStage({
  spec,
  emotion = "idle",
  hop = 0,
  equipped,
  label,
  className,
  children,
}: {
  spec: CatSpec;
  equipped?: Loadout;
  emotion?: Emotion;
  hop?: number;
  label: string;
  className?: string;
  children?: ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  return (
    <div className={`relative ${className ?? ""}`} role="img" aria-label={label}>
      <Canvas
        flat
        dpr={[1, 2]}
        frameloop={reduced ? "demand" : "always"}
        camera={{ position: [3.3, 2.2, 4.6], fov: 30 }}
        onCreated={({ camera }) => camera.lookAt(0, 0.65, 0)}
      >
        <VoxelLights />
        <PresentationControls global={false} polar={[-0.1, 0.25]} azimuth={[-Infinity, Infinity]} snap={false} speed={1.4}>
          <VoxelCat spec={spec} equipped={equipped} emotion={emotion} hop={hop} still={reduced} position={[0, 0, 0.1]} rotation={[0, 0.35, 0]} />
        </PresentationControls>
        <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={4} blur={2.2} far={2} color="#1b2b66" frames={reduced ? 1 : Infinity} />
        {children}
      </Canvas>
    </div>
  );
}
