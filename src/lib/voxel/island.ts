/**
 * Floating voxel islands for the course map, in the Эбру palette: a paper top, pigment strata
 * like a marbled sheet seen edge-on, an ink tip underneath. Pure data (voxels), meshed by
 * mesher.ts — testable without three.js.
 */
import { seededRandom } from "@/domain/random";
import type { Voxel } from "./mesher";

export const ISLAND_PIGMENTS = {
  ink: "#1b2b66",
  tide: "#3c6bb3",
  glacial: "#a9c5dc",
  coral: "#df6a42",
  saffron: "#e5a93b",
  paper: "#f6f2ea",
  paperDeep: "#ebe2d2",
  bath: "#e8eff3",
} as const;

/** Each island gets a leading pigment, cycling like the module sheets. */
export const ISLAND_ACCENTS = [ISLAND_PIGMENTS.saffron, ISLAND_PIGMENTS.coral, ISLAND_PIGMENTS.tide, ISLAND_PIGMENTS.glacial] as const;

/** Voxel edge in world units for full islands and for the distant «скоро» silhouettes. */
export const ISLAND_VOXEL = 0.18;
export const SILHOUETTE_VOXEL = 0.3;
/** Full island radius in voxels (≈1.45 world units). */
export const ISLAND_RADIUS = 8;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: [number, number, number]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;

/** Mix two hex colours (t = 0 → a, 1 → b). */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

/** Locked islands are washed out: most of the pigment rinsed toward a cool grey. */
export function desaturate(hex: string, amount = 0.7): string {
  const [r, g, b] = hexToRgb(hex);
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  const grey: [number, number, number] = [l * 0.97, l * 0.99, l * 1.04];
  return toHex([r + (grey[0] - r) * amount, g + (grey[1] - g) * amount, b + (grey[2] - b) * amount]);
}

export type IslandOptions = {
  seed: number;
  accent: string;
  locked?: boolean;
};

/**
 * A full island centred on x = z = 0 with its walkable top layer at y = 0 (voxel coordinates).
 * Shape: a noisy disc on top, tapering to an inverted cone; strata follow the depth.
 */
export function buildIsland({ seed, accent, locked = false }: IslandOptions): Voxel[] {
  const rnd = seededRandom(seed);
  const R = ISLAND_RADIUS;
  const depth = 7;
  // edge wobble: a few low-frequency harmonics around the rim
  const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  const rim = (a: number) => R * (0.86 + 0.08 * Math.sin(a * 2 + ph[0]) + 0.05 * Math.sin(a * 3 + ph[1]) + 0.03 * Math.sin(a * 5 + ph[2]));
  const paint = (c: string) => (locked ? desaturate(c) : c);
  const P = ISLAND_PIGMENTS;
  const strata = [P.paperDeep, accent, P.paper, accent, mix(accent, P.ink, 0.35), P.tide, P.ink];
  const out: Voxel[] = [];
  for (let x = -R; x <= R; x++)
    for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z);
      const r = rim(Math.atan2(z, x));
      if (d > r) continue;
      // inverted cone: deep in the middle, a single slab at the rim
      const k = 1 - d / r;
      const cells = 1 + Math.floor(Math.pow(k, 0.75) * depth);
      for (let i = 0; i < cells; i++) {
        let c: string;
        // the top is paper tinted by the island's pigment, flecked like a fresh sheet
        if (i === 0) {
          const r = rnd();
          c = r < 0.1 ? mix(P.paper, accent, 0.6) : r < 0.2 ? P.paper : mix(P.paper, accent, 0.22);
        }
        else c = strata[Math.min(strata.length - 1, i - 1)];
        out.push({ x, y: -i, z, color: paint(c) });
      }
    }
  // decor: little ebru tulips (the classic marbling motif) — a leaf and a bloom — and a pebble
  const flowers = 3 + Math.floor(rnd() * 3);
  for (let f = 0; f < flowers; f++) {
    const a = rnd() * Math.PI * 2;
    const dist = R * (0.35 + rnd() * 0.35);
    const fx = Math.round(Math.cos(a) * dist);
    const fz = Math.round(Math.sin(a) * dist);
    const bloom = f % 3 === 0 ? P.coral : f % 3 === 1 ? P.saffron : mix(P.coral, P.paper, 0.35);
    out.push({ x: fx, y: 1, z: fz, color: paint(P.tide) }, { x: fx, y: 2, z: fz, color: paint(bloom) });
  }
  const pa = rnd() * Math.PI * 2;
  out.push({ x: Math.round(Math.cos(pa) * R * 0.6), y: 1, z: Math.round(Math.sin(pa) * R * 0.6), color: paint(P.glacial) });
  return out;
}

/** A low-detail silhouette for a slot that isn't published yet: one rinsed tone, no decor. */
export function buildSilhouette(seed: number): Voxel[] {
  const rnd = seededRandom(seed);
  const R = 5;
  const ph = rnd() * 6.28;
  const tone = mix(ISLAND_PIGMENTS.glacial, ISLAND_PIGMENTS.bath, 0.35);
  const under = mix(ISLAND_PIGMENTS.glacial, ISLAND_PIGMENTS.tide, 0.3);
  const out: Voxel[] = [];
  for (let x = -R; x <= R; x++)
    for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z);
      const r = R * (0.88 + 0.12 * Math.sin(Math.atan2(z, x) * 2 + ph));
      if (d > r) continue;
      const cells = 1 + Math.floor((1 - d / r) * 3);
      for (let i = 0; i < cells; i++) out.push({ x, y: -i, z, color: i === 0 ? tone : under });
    }
  return out;
}

/** A floating padlock over a locked island (ink body, paper keyhole, saffron shackle). */
export function buildPadlock(): Voxel[] {
  const P = ISLAND_PIGMENTS;
  const out: Voxel[] = [];
  for (let x = -2; x <= 2; x++)
    for (let y = 0; y <= 3; y++) {
      const hole = x === 0 && (y === 1 || y === 2);
      out.push({ x, y, z: 0, color: hole ? P.paper : P.ink });
    }
  for (const [x, y] of [[-2, 4], [-2, 5], [-1, 6], [0, 6], [1, 6], [2, 5], [2, 4]] as const) out.push({ x, y, z: 0, color: P.saffron });
  return out;
}

/** A coral pennant on an ink pole for a completed island. */
export function buildFlag(): Voxel[] {
  const P = ISLAND_PIGMENTS;
  const out: Voxel[] = [];
  for (let y = 1; y <= 7; y++) out.push({ x: 0, y, z: 0, color: P.ink });
  // a pennant pointing away from the pole: 4 tall, 4 tall, then a 2-voxel tip
  for (const [x, y0, y1] of [[1, 4, 7], [2, 4, 7], [3, 5, 6]] as const) for (let y = y0; y <= y1; y++) out.push({ x, y, z: 0, color: P.coral });
  return out;
}
