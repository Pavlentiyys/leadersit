"use client";
/**
 * The 3D course map: one floating voxel island per curriculum slot on a dotted path over the
 * bath, the student's own cat on the current island. Purely decorative — the HTML island list
 * next to it is the accessible source of truth (the wrapper is aria-hidden).
 */
import { LockSimple } from "@phosphor-icons/react/dist/ssr";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { idles, islandPositions, type Island, type Tier } from "@/domain/map";
import type { Loadout } from "@/lib/voxel/accessories";
import type { CatSpec } from "@/lib/voxel/cat";
import {
  buildFlag,
  buildIsland,
  buildPadlock,
  buildSilhouette,
  ISLAND_ACCENTS,
  ISLAND_PIGMENTS as P,
  ISLAND_VOXEL,
  SILHOUETTE_VOXEL,
} from "@/lib/voxel/island";
import { meshVoxels, type Voxel } from "@/lib/voxel/mesher";
import { VoxelCat } from "./voxel-cat";

/** Height of an island's walkable top above the water. */
const ISLAND_Y = 0.9;
const TOP = ISLAND_Y + ISLAND_VOXEL;
const MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true });

function voxelGeometry(vox: Voxel[], size: number) {
  const m = meshVoxels(vox, size, [0.5, 0, 0.5]); // centre the x/z cells on the origin
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
  g.setAttribute("color", new THREE.BufferAttribute(m.colors, 3));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  return g;
}

export type IslandSceneProps = {
  islands: Island[];
  /** index of the island the cat stands on */
  catIndex: number;
  cat: CatSpec;
  loadout: Loadout;
  tier: Exclude<Tier, 0>;
  /** island the camera glides to */
  focus: number;
  /** island highlighted from the list or under the pointer */
  hot: number | null;
  onHover: (i: number | null) => void;
  onPick: (i: number) => void;
  /** horizontal px the list overlay covers on the left (the scene centres in what is left) */
  shiftPx: number;
  /** pointer can't hover (touch): no orbit controls, so the page still scrolls under a finger */
  touch: boolean;
  onContextLost: () => void;
  onDecline: () => void;
};

export default function IslandScene(props: IslandSceneProps) {
  const full = props.tier === 2;
  const { onContextLost } = props;
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  // R3F force-loses the context itself when the canvas unmounts (e.g. «2D-вид»): that isn't a crash
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return (
    <div className="relative size-full overflow-hidden">
      <Canvas
        flat
        shadows={full}
        dpr={full ? [1, 2] : 1}
        frameloop={idles(props.tier) ? "always" : "demand"}
        camera={{ fov: 36, near: 0.5, far: 80, position: [0, 6, 8] }}
        gl={{
          antialias: true,
          powerPreference: full ? "high-performance" : "low-power",
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener(
            "webglcontextlost",
            (e) => {
              e.preventDefault();
              if (alive.current) onContextLost();
            },
            { once: true },
          );
        }}
        data-testid="island-canvas"
        data-tier={props.tier}
      >
        <color attach="background" args={[P.bath]} />
        <fog attach="fog" args={[P.bath, 20, 44]} />
        <hemisphereLight args={["#f6f2ea", "#3c6bb3", 1.7]} />
        <directionalLight
          position={[6, 14, 4]}
          intensity={1.6}
          color="#fff4e0"
          castShadow={full}
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={14}
          shadow-camera-bottom={-30}
          shadow-camera-near={1}
          shadow-camera-far={50}
          shadow-bias={-0.0005}
          shadow-radius={3}
        />
        {full ? <PerformanceMonitor onDecline={props.onDecline} /> : null}
        <World {...props} />
        <LabelProjector
          islands={props.islands}
          catIndex={props.catIndex}
          labels={labels}
        />
        {props.touch ? null : (
          <OrbitControls
            makeDefault
            enablePan={false}
            enableZoom={false}
            enableDamping
            rotateSpeed={0.45}
            minPolarAngle={0.55}
            maxPolarAngle={1.12}
            minAzimuthAngle={-0.55}
            maxAzimuthAngle={0.55}
          />
        )}
      </Canvas>
      {/* island labels: plain DOM over the canvas, moved by LabelProjector (no extra React roots) */}
      <div className="pointer-events-none absolute inset-0 select-none">
        {props.islands.map((isl, i) => (
          <div
            key={isl.slot}
            ref={(el) => {
              labels.current[i] = el;
            }}
            className="absolute top-0 left-0 will-change-transform"
            style={{ visibility: "hidden", zIndex: props.hot === i ? 2 : 1 }}
          >
            <IslandLabel island={isl} hot={props.hot === i} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Projects each island's label anchor to screen space on every rendered frame. */
function LabelProjector({
  islands,
  catIndex,
  labels,
}: {
  islands: Island[];
  catIndex: number;
  labels: React.RefObject<(HTMLDivElement | null)[]>;
}) {
  const positions = useMemo(
    () => islandPositions(islands.length),
    [islands.length],
  );
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    islands.forEach((isl, i) => {
      const el = labels.current[i];
      if (!el) return;
      const [x, z] = positions[i];
      const y =
        isl.state === "soon"
          ? 1.25
          : ISLAND_Y +
            (i === catIndex
              ? 1.75
              : isl.state === "locked"
                ? 1.95
                : isl.state === "done"
                  ? 1.65
                  : 0.9);
      v.set(x, y, z).project(camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      el.style.visibility = visible ? "visible" : "hidden";
      el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -100%)`;
    });
  });
  return null;
}

function World({
  islands,
  catIndex,
  cat,
  loadout,
  tier,
  focus,
  hot,
  onHover,
  onPick,
  shiftPx,
}: IslandSceneProps) {
  const positions = useMemo(
    () => islandPositions(islands.length),
    [islands.length],
  );
  const full = tier === 2;
  useEffect(() => () => void (document.body.style.cursor = ""), []);
  return (
    <>
      <Water full={full} />
      <PathDots islands={islands} positions={positions} />
      {islands.map((isl, i) => (
        <IslandNode
          key={isl.slot}
          island={isl}
          index={i}
          position={positions[i]}
          hot={hot === i}
          full={full}
          onHover={onHover}
          onPick={onPick}
        >
          {i === catIndex ? (
            <VoxelCat
              spec={cat}
              equipped={loadout}
              emotion="happy"
              still={!full}
              scale={0.78}
              position={[0.15, ISLAND_VOXEL, 0.45]}
              rotation={[0, 0.25, 0]}
            />
          ) : null}
        </IslandNode>
      ))}
      <CameraRig
        target={positions[focus] ?? positions[0]}
        shiftPx={shiftPx}
        smooth={full}
      />
    </>
  );
}

function Water({ full }: { full: boolean }) {
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0, -12]}
      receiveShadow={full}
    >
      <planeGeometry args={[140, 140]} />
      <meshLambertMaterial color="#e9f1f6" />
    </mesh>
  );
}

/** Stepping stones between islands: saffron where the way is open, rinsed where it isn't yet. */
function PathDots({
  islands,
  positions,
}: {
  islands: Island[];
  positions: [number, number][];
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dots = useMemo(() => {
    const out: { p: THREE.Vector3; color: string }[] = [];
    const curve = new THREE.CatmullRomCurve3(
      positions.map(([x, z]) => new THREE.Vector3(x, 0.03, z)),
    );
    const segs = positions.length - 1;
    const perSeg = 7;
    for (let s = 0; s < segs; s++) {
      const to = islands[s + 1];
      const color =
        to.state === "soon"
          ? "#c4d6e3"
          : to.state === "locked"
            ? "#b8c0cc"
            : P.saffron;
      // skip the stretch hidden under each island
      for (let k = 2; k <= perSeg - 2; k++)
        out.push({ p: curve.getPoint((s + k / perSeg) / segs), color });
    }
    return out;
  }, [islands, positions]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    dots.forEach((d, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(d.p.x, d.p.y, d.p.z));
      mesh.setColorAt(i, c.set(d.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [dots]);
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, dots.length]}
      frustumCulled={false}
    >
      <cylinderGeometry args={[0.13, 0.15, 0.06, 10]} />
      <meshLambertMaterial />
    </instancedMesh>
  );
}

function IslandNode({
  island,
  index,
  position: [x, z],
  hot,
  full,
  onHover,
  onPick,
  children,
}: {
  island: Island;
  index: number;
  position: [number, number];
  hot: boolean;
  full: boolean;
  onHover: (i: number | null) => void;
  onPick: (i: number) => void;
  children?: React.ReactNode;
}) {
  const soon = island.state === "soon";
  const locked = island.state === "locked";
  const geo = useMemo(
    () =>
      soon
        ? voxelGeometry(
            buildSilhouette(500 + island.slot * 13),
            SILHOUETTE_VOXEL,
          )
        : voxelGeometry(
            buildIsland({
              seed: 900 + island.slot * 31,
              accent: ISLAND_ACCENTS[(island.slot - 1) % ISLAND_ACCENTS.length],
              locked,
            }),
            ISLAND_VOXEL,
          ),
    [soon, locked, island.slot],
  );
  const marker = useMemo(
    () =>
      locked
        ? voxelGeometry(buildPadlock(), 0.09)
        : island.state === "done"
          ? voxelGeometry(buildFlag(), 0.11)
          : null,
    [locked, island.state],
  );
  useEffect(
    () => () => {
      geo.dispose();
      marker?.dispose();
    },
    [geo, marker],
  );
  const group = useRef<THREE.Group>(null);
  const lock = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const phase = index * 1.7;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (group.current) {
      const s = THREE.MathUtils.damp(
        group.current.scale.x,
        hot ? 1.06 : 1,
        10,
        1 / 60,
      );
      group.current.scale.setScalar(s);
      if (Math.abs(s - (hot ? 1.06 : 1)) > 0.001) invalidate(); // finish the hover pop on demand frames
      group.current.position.y =
        full && !soon ? Math.sin(t * 0.7 + phase) * 0.06 : 0;
    }
    if (lock.current && full)
      lock.current.rotation.y = Math.sin(t * 0.9 + phase) * 0.5;
  });

  const interactive = !soon;
  const handlers = interactive
    ? {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHover(index);
          document.body.style.cursor =
            island.state === "open" || island.state === "done"
              ? "pointer"
              : "help";
        },
        onPointerOut: () => {
          onHover(null);
          document.body.style.cursor = "";
        },
        onClick: (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta > 8) return; // that was a drag to look around, not a tap
          onPick(index);
        },
      }
    : {};

  const y = soon ? 0.35 : ISLAND_Y;
  return (
    <group position={[x, y, z]}>
      <group ref={group}>
        <mesh
          geometry={geo}
          material={MATERIAL}
          castShadow={full && !soon}
          receiveShadow={full && !soon}
          {...handlers}
        />
        {marker && locked ? (
          <group ref={lock} position={[0, 1.15, 0]}>
            <mesh geometry={marker} material={MATERIAL} />
          </group>
        ) : null}
        {marker && !locked ? (
          <mesh
            geometry={marker}
            material={MATERIAL}
            position={[-0.7, ISLAND_VOXEL, -0.35]}
            castShadow={full}
          />
        ) : null}
        {children}
      </group>
      <Ripples soon={soon} locked={locked} hot={hot} />
    </group>
  );
}

/** Concentric rings on the bath under each island — the drop that made the pattern. */
function Ripples({
  soon,
  locked,
  hot,
}: {
  soon: boolean;
  locked: boolean;
  hot: boolean;
}) {
  const base = soon ? 1.9 : 1.75;
  const color = hot ? P.coral : locked || soon ? "#c4d0dc" : P.glacial;
  return (
    <group
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.02 - (soon ? 0.35 : ISLAND_Y), 0]}
    >
      {[0, 1].map((k) => (
        <mesh key={k}>
          <ringGeometry
            args={[base + k * 0.45, base + k * 0.45 + (hot ? 0.09 : 0.06), 48]}
          />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={k ? 0.5 : 0.85}
            fog
          />
        </mesh>
      ))}
    </group>
  );
}

function IslandLabel({ island, hot }: { island: Island; hot: boolean }) {
  const soon = island.state === "soon";
  const tone =
    island.state === "done"
      ? "bg-ink-pool text-on-ink"
      : island.state === "open"
        ? "bg-coral text-on-ink"
        : "bg-paper/90 text-ink-soft";
  return (
    <div className="flex flex-col items-center gap-1">
      {hot && !soon ? (
        <div
          data-testid="island-tooltip"
          className="w-max max-w-[15rem] rounded-[10px] bg-paper px-3 py-2 text-center shadow-sheet"
        >
          <p className="font-display text-base leading-tight font-bold text-ink">
            {island.title}
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">{island.status}</p>
        </div>
      ) : null}
      <span
        className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap shadow-sheet tnum ${tone}`}
      >
        <span className="font-display text-sm font-bold">{island.slot}</span>
        {soon ? <span>скоро</span> : null}
        {island.state === "done" && island.best !== null ? (
          <span>★ {island.best}</span>
        ) : null}
        {island.state === "locked" ? (
          <LockSimple size={12} weight="bold" />
        ) : null}
      </span>
    </div>
  );
}

type Orbit = { target: THREE.Vector3; update: () => void };

function aim(camera: THREE.Camera, at: THREE.Vector3, controls: Orbit | null) {
  if (controls) {
    controls.target.copy(at);
    controls.update();
  } else camera.lookAt(at);
}

/** Keeps the focused island in view: glides there on T2, jumps on T1 / reduced motion. */
function CameraRig({
  target,
  shiftPx,
  smooth,
}: {
  target: [number, number];
  shiftPx: number;
  smooth: boolean;
}) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls);
  const cur = useRef<THREE.Vector3 | null>(null);
  const want = useMemo(
    () => new THREE.Vector3(target[0] * 0.8, TOP, target[1] - 1.5),
    [target],
  );

  // frame the scene for this size; portrait screens step back so the path fits
  useLayoutEffect(() => {
    const { camera, invalidate } = get();
    const cam = camera as THREE.PerspectiveCamera;
    const usable = Math.max(
      0.6,
      (size.width - shiftPx) / Math.max(1, size.height),
    );
    const back = usable < 1 ? 1 + (1 - usable) * 0.9 : 1;
    if (!cur.current) cur.current = want.clone();
    cam.position.set(
      cur.current.x,
      cur.current.y + 10.2 * back,
      cur.current.z + 10.6 * back,
    );
    if (shiftPx > 0)
      cam.setViewOffset(
        size.width,
        size.height,
        -shiftPx / 2,
        0,
        size.width,
        size.height,
      );
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    aim(cam, cur.current, controls as Orbit | null);
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reframe on resize only; focus changes glide in useFrame
  }, [size.width, size.height, shiftPx, controls, get]);

  useEffect(() => get().invalidate(), [want, get]);

  useFrame((state, delta) => {
    const c = cur.current;
    if (!c || c.distanceToSquared(want) < 1e-5) return;
    const next = smooth
      ? c.clone().lerp(want, 1 - Math.exp(-3.5 * Math.min(delta, 1 / 30)))
      : want.clone();
    state.camera.position.add(next.clone().sub(c));
    c.copy(next);
    aim(state.camera, c, state.controls as Orbit | null);
    state.invalidate();
  });
  return null;
}
