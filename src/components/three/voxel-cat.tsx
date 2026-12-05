"use client";
import { useFrame } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ACCESSORY_SLOTS, buildAccessory, type AccessoryKey, type Attach, type Loadout } from "@/lib/voxel/accessories";
import { buildCat, VOXEL, type CatSpec } from "@/lib/voxel/cat";
import { meshVoxels, type Voxel } from "@/lib/voxel/mesher";

export type Emotion = "idle" | "happy" | "sad" | "talking";

/** One material for every cat: vertex colours carry the coat and the baked toy lighting. */
const MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true });

type Geos = {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  earL: THREE.BufferGeometry;
  earR: THREE.BufferGeometry;
  legs: THREE.BufferGeometry;
  tail: THREE.BufferGeometry[];
  pivots: ReturnType<typeof buildCat>["pivots"];
};

function toGeometry(vox: Voxel[], origin: [number, number, number]) {
  const m = meshVoxels(vox, VOXEL, origin);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
  g.setAttribute("color", new THREE.BufferAttribute(m.colors, 3));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  return g;
}

// Small LRU: the same spec (a breed, a student's saved cat) is built once per page.
const cache = new Map<string, Geos>();
function geometriesFor(spec: CatSpec): Geos {
  const k = JSON.stringify(spec);
  const hit = cache.get(k);
  if (hit) {
    cache.delete(k);
    cache.set(k, hit);
    return hit;
  }
  const p = buildCat(spec);
  const g: Geos = {
    body: toGeometry(p.body, [0, 0, 0]),
    legs: toGeometry(p.legs, [0, 0, 0]),
    head: toGeometry(p.head, p.pivots.head),
    eyes: toGeometry(p.eyes, p.pivots.eyes),
    earL: toGeometry(p.earL, p.pivots.earL),
    earR: toGeometry(p.earR, p.pivots.earR),
    tail: p.tail.map((seg) => toGeometry(seg, [0, 0, 0])),
    pivots: p.pivots,
  };
  cache.set(k, g);
  if (cache.size > 24) {
    const [oldKey, old] = cache.entries().next().value as [string, Geos];
    cache.delete(oldKey);
    for (const geo of [old.body, old.legs, old.head, old.eyes, old.earL, old.earR, ...old.tail]) geo.dispose();
  }
  return g;
}

// Accessories are cached per (cat, item): their shape is fitted to that cat's frame.
const accCache = new Map<string, { geo: THREE.BufferGeometry; attach: Attach }>();
function accessoryGeometry(spec: CatSpec, key: AccessoryKey) {
  const k = `${JSON.stringify(spec)}|${key}`;
  const hit = accCache.get(k);
  if (hit) return hit;
  const cat = buildCat(spec);
  const a = buildAccessory(key, cat);
  // head items live in the head group (origin = head pivot); body items in the torso; tail items
  // in the tail tip's local space, like the tail segments themselves
  const entry = { geo: toGeometry(a.voxels, a.attach === "head" ? cat.pivots.head : [0, 0, 0]), attach: a.attach };
  accCache.set(k, entry);
  if (accCache.size > 64) {
    const [oldKey, old] = accCache.entries().next().value as [string, { geo: THREE.BufferGeometry }];
    accCache.delete(oldKey);
    old.geo.dispose();
  }
  return entry;
}

const v = (p: [number, number, number]) => new THREE.Vector3(p[0] * VOXEL, p[1] * VOXEL, p[2] * VOXEL);

export function VoxelCat({
  spec,
  emotion = "idle",
  hop = 0,
  still = false,
  equipped,
  ...groupProps
}: {
  spec: CatSpec;
  /** accessories to wear, one per slot */
  equipped?: Loadout;
  emotion?: Emotion;
  /** increment to make the cat hop once (GSAP) */
  hop?: number;
  /** reduced motion: hold a static pose */
  still?: boolean;
} & Omit<React.ComponentProps<"group">, "children">) {
  const geos = useMemo(() => geometriesFor(spec), [spec]);
  const loadoutKey = ACCESSORY_SLOTS.map((s) => equipped?.[s] ?? "").join("|");
  const worn = useMemo(() => {
    const keys = loadoutKey.split("|").filter(Boolean) as AccessoryKey[];
    const parts = keys.map((key) => ({ key, ...accessoryGeometry(spec, key) }));
    return { head: parts.filter((p) => p.attach === "head"), body: parts.filter((p) => p.attach === "body"), tail: parts.filter((p) => p.attach === "tail") };
  }, [spec, loadoutKey]);
  const root = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const earL = useRef<THREE.Group>(null);
  const earR = useRef<THREE.Group>(null);
  const tail = useRef<(THREE.Group | null)[]>([]);
  const blink = useRef({ next: 2, until: 0 }); // first blink at 2s, then randomised in useFrame
  const twitch = useRef({ next: 4, until: 0, side: 1 });

  useEffect(() => {
    if (!hop || still || !root.current) return;
    const g = root.current;
    const tl = gsap.timeline();
    tl.to(g.position, { y: 0.35, duration: 0.22, ease: "power2.out" })
      .to(g.scale, { x: 0.95, y: 1.06, z: 0.95, duration: 0.22, ease: "power2.out" }, 0)
      .to(g.position, { y: 0, duration: 0.3, ease: "bounce.out" })
      .to(g.scale, { x: 1, y: 1, z: 1, duration: 0.3, ease: "elastic.out(1, 0.5)" }, "<");
    return () => {
      tl.kill();
    };
  }, [hop, still]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const damp = (cur: number, target: number, k = 8) => THREE.MathUtils.damp(cur, target, k, delta);
    const mood = emotion;
    const sad = mood === "sad";
    const happy = mood === "happy";

    if (torso.current) torso.current.position.y = still ? 0 : Math.sin(t * 2.2) * 0.012;
    if (head.current) {
      const nod = mood === "talking" && !still ? Math.sin(t * 9) * 0.05 : 0;
      head.current.rotation.x = damp(head.current.rotation.x, (sad ? 0.28 : 0) + nod);
      head.current.rotation.z = damp(head.current.rotation.z, still ? 0 : Math.sin(t * 0.7) * 0.05);
    }

    // ears: flat when sad, perked when happy, an occasional twitch otherwise
    const tw = twitch.current;
    if (!still && t > tw.next) {
      tw.until = t + 0.18;
      tw.next = t + 3 + Math.random() * 5;
      tw.side = Math.random() > 0.5 ? 1 : -1;
    }
    const earBase = sad ? 0.7 : happy ? -0.15 : 0;
    if (earL.current) earL.current.rotation.z = damp(earL.current.rotation.z, earBase + (t < tw.until && tw.side < 0 ? 0.5 : 0), 14);
    if (earR.current) earR.current.rotation.z = damp(earR.current.rotation.z, -earBase - (t < tw.until && tw.side > 0 ? 0.5 : 0), 14);

    // blink
    const b = blink.current;
    if (!still && t > b.next) {
      b.until = t + 0.12;
      b.next = t + 2.5 + Math.random() * 3;
    }
    if (eyes.current) eyes.current.scale.y = t < b.until || (happy && !still) ? 0.25 : 1;

    // tail: a travelling wave through three segments, raised when happy, low when sad
    const lift = sad ? -0.15 : happy ? 1.0 : 0.65;
    const speed = happy ? 6 : 2.4;
    tail.current.forEach((seg, i) => {
      if (!seg) return;
      seg.rotation.x = damp(seg.rotation.x, i === 0 ? lift : sad ? -0.1 : 0.35);
      seg.rotation.y = still ? 0 : Math.sin(t * speed - i * 0.9) * (0.18 + i * 0.08);
    });
  });

  const p = geos.pivots;
  return (
    <group {...groupProps}>
      <group ref={root}>
        <group ref={torso}>
          <mesh geometry={geos.body} material={MATERIAL} castShadow />
          <mesh geometry={geos.legs} material={MATERIAL} castShadow />
          {worn.body.map((a) => (
            <mesh key={a.key} geometry={a.geo} material={MATERIAL} castShadow />
          ))}
          <group ref={head} position={v(p.head)}>
            <mesh geometry={geos.head} material={MATERIAL} castShadow />
            {worn.head.map((a) => (
              <mesh key={a.key} geometry={a.geo} material={MATERIAL} castShadow />
            ))}
            <group position={v(p.eyes).sub(v(p.head))}>
              <group ref={eyes}>
                <mesh geometry={geos.eyes} material={MATERIAL} />
              </group>
            </group>
            <group ref={earL} position={v(p.earL).sub(v(p.head))}>
              <mesh geometry={geos.earL} material={MATERIAL} castShadow />
            </group>
            <group ref={earR} position={v(p.earR).sub(v(p.head))}>
              <mesh geometry={geos.earR} material={MATERIAL} castShadow />
            </group>
          </group>
          <group position={v(p.tail)}>
            <group ref={(el) => void (tail.current[0] = el)}>
              <mesh geometry={geos.tail[0]} material={MATERIAL} castShadow />
              <group position={[0, 0, -3 * VOXEL]} ref={(el) => void (tail.current[1] = el)}>
                <mesh geometry={geos.tail[1]} material={MATERIAL} castShadow />
                <group position={[0, 0, -3 * VOXEL]} ref={(el) => void (tail.current[2] = el)}>
                  <mesh geometry={geos.tail[2]} material={MATERIAL} castShadow />
                  {worn.tail.map((a) => (
                    <mesh key={a.key} geometry={a.geo} material={MATERIAL} castShadow />
                  ))}
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
