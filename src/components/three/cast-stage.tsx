"use client";
import { ContactShadows } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { BreedId } from "@/lib/voxel/cat";
import { VoxelLights } from "./cat-stage";
import { VoxelCat } from "./voxel-cat";

const GAP = 2.05;
const LOOK_Y = 0.75;

/** x of the i-th cat in a lineup of n, centred on the origin. */
const lineupX = (i: number, n: number) => (i - (n - 1) / 2) * GAP;

/**
 * Frames the lineup. On a wide stage the whole cast stays in frame; on a narrow one the camera
 * travels to the picked cat, so a phone shows it with its neighbours instead of eight specks.
 */
function CameraRig({ targetX, span, still }: { targetX: number; span: number; still: boolean }) {
  const fov = useThree((s) => (s.camera as THREE.PerspectiveCamera).fov);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const get = useThree((s) => s.get);
  // how far back the camera must stand to fit the whole lineup (plus a cat's width of margin)
  const halfFov = THREE.MathUtils.degToRad(fov / 2);
  const fitDist = (span / 2 + 1) / (Math.tan(halfFov) * aspect);
  const wide = fitDist <= 12.5;
  // narrow: about three cats across, the picked one in the middle (or at the end of the row)
  const dist = wide ? Math.max(fitDist, 7) : THREE.MathUtils.clamp(3.4 / (Math.tan(halfFov) * aspect), 8, 14);
  const halfView = Math.tan(halfFov) * aspect * dist;
  const x = wide ? 0 : THREE.MathUtils.clamp(targetX, -span / 2 + halfView - 0.6, span / 2 - halfView + 0.6);

  // the camera is three's object, not React state: reach it through the store, not a hook value
  useEffect(() => {
    if (!still) return;
    const { camera, invalidate } = get();
    camera.position.set(x, 1.7, dist);
    camera.lookAt(x, LOOK_Y, 0);
    invalidate();
  }, [still, x, dist, get]);

  useFrame(({ camera }, delta) => {
    if (still) return;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, x, 4, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, dist, 4, delta);
    camera.position.y = 1.7;
    camera.lookAt(camera.position.x, LOOK_Y, 0);
  });
  return null;
}

/** The landing's cast: every cat in one canvas (one WebGL context); tap a cat to meet it. */
export default function CastStage({
  cast,
  picked,
  onPick,
  active,
  still,
  onLost,
}: {
  cast: readonly BreedId[];
  picked: number;
  onPick: (i: number) => void;
  /** the stage is on screen: animate; off screen the canvas stops drawing */
  active: boolean;
  /** reduced motion: static poses, the camera cuts instead of travelling */
  still: boolean;
  onLost: () => void;
}) {
  const [hops, setHops] = useState(() => cast.map(() => 0));
  const [hover, setHover] = useState(false);
  const first = useRef(true);
  const lost = useRef(onLost);
  useEffect(() => {
    lost.current = onLost;
  }, [onLost]);
  // fiber forces a context loss when the canvas unmounts; only a loss while mounted is a real one
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // the picked cat hops once to answer the pick (not on the first render)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setHops((h) => h.map((v, i) => (i === picked ? v + 1 : v)));
  }, [picked]);

  const span = lineupX(cast.length - 1, cast.length) * 2 + GAP;

  return (
    <Canvas
      flat
      dpr={[1, 1.75]}
      frameloop={active && !still ? "always" : "demand"}
      camera={{ position: [0, 1.7, 11.5], fov: 30 }}
      gl={{ powerPreference: "low-power" }}
      style={{ cursor: hover ? "pointer" : "default" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener(
          "webglcontextlost",
          (e) => {
            e.preventDefault();
            if (alive.current) lost.current();
          },
          { once: true },
        );
      }}
    >
      <VoxelLights />
      <CameraRig targetX={lineupX(picked, cast.length)} span={span} still={still} />
      {cast.map((id, i) => (
        <VoxelCat
          key={id}
          spec={{ breed: id }}
          emotion={i === picked ? "talking" : "idle"}
          hop={hops[i]}
          still={still}
          position={[lineupX(i, cast.length), 0, i === picked ? 0.45 : 0]}
          rotation={[0, i === picked ? 0.15 : 0.5, 0]}
          onClick={(e) => {
            e.stopPropagation();
            onPick(i);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(true);
          }}
          onPointerOut={() => setHover(false)}
        />
      ))}
      {/* the cats barely leave the floor, so one baked shadow pass is enough */}
      <ContactShadows position={[0, 0, 0]} opacity={0.3} scale={span + 4} blur={2.4} far={2} color="#1b2b66" frames={1} />
    </Canvas>
  );
}
