/**
 * Procedural voxel cats. A CatSpec (breed + optional coat/eye overrides) is all that is stored;
 * the same spec always builds the same cat. Coordinates: x across, y up, z forward (head at +z).
 */
import { z } from "zod";
import { box, type Voxel } from "./mesher";

export const VOXEL = 0.1; // world units per voxel

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

export const BREED_IDS = ["kotlid", "mainecoon", "siamese", "british", "bengal", "sphynx", "fold", "persian"] as const;
export type BreedId = (typeof BREED_IDS)[number];

export const catSpec = z.object({
  breed: z.enum(BREED_IDS),
  coat: z.object({ base: hex, secondary: hex, belly: hex }).optional(),
  eyes: hex.optional(),
});
export type CatSpec = z.infer<typeof catSpec>;

type Ears = "pointy" | "tufted" | "huge" | "round" | "folded";
type Pattern = "tuxedo" | "tabby" | "colorpoint" | "solid" | "rosette" | "hairless" | "bicolor";

export type Breed = {
  id: BreedId;
  name: string;
  /** body w × h × l, head w × h × d, leg height — in voxels */
  body: [number, number, number];
  head: [number, number, number];
  leg: number;
  ears: Ears;
  pattern: Pattern;
  tailFluff: 0 | 1;
  mane?: boolean;
  flatFace?: boolean;
  colors: { base: string; secondary: string; belly: string; eye: string; nose: string; inner: string };
};

export const BREEDS: Record<BreedId, Breed> = {
  kotlid: {
    id: "kotlid", name: "Котлид — кот в смокинге",
    body: [7, 6, 11], head: [9, 7, 6], leg: 4, ears: "pointy", pattern: "tuxedo", tailFluff: 0,
    colors: { base: "#1d1b24", secondary: "#2b2833", belly: "#f6f2ea", eye: "#e5a93b", nose: "#df6a42", inner: "#df6a42" },
  },
  mainecoon: {
    id: "mainecoon", name: "Мейн-кун",
    body: [9, 7, 14], head: [10, 8, 7], leg: 5, ears: "tufted", pattern: "tabby", tailFluff: 1, mane: true,
    colors: { base: "#9a6a3e", secondary: "#4e321e", belly: "#e2cfae", eye: "#86a845", nose: "#c26e5a", inner: "#e7b8a0" },
  },
  siamese: {
    id: "siamese", name: "Сиамская",
    body: [6, 6, 12], head: [8, 7, 6], leg: 5, ears: "huge", pattern: "colorpoint", tailFluff: 0,
    colors: { base: "#efe3cf", secondary: "#4a3328", belly: "#f6efe2", eye: "#3c6bb3", nose: "#4a3328", inner: "#d9a99a" },
  },
  british: {
    id: "british", name: "Британец",
    body: [8, 6, 10], head: [10, 8, 6], leg: 3, ears: "round", pattern: "solid", tailFluff: 1,
    colors: { base: "#8a96a8", secondary: "#76829a", belly: "#9aa5b5", eye: "#e0892b", nose: "#5d6577", inner: "#b8a3a8" },
  },
  bengal: {
    id: "bengal", name: "Бенгальская",
    body: [7, 6, 12], head: [8, 7, 6], leg: 5, ears: "pointy", pattern: "rosette", tailFluff: 0,
    colors: { base: "#dc9a44", secondary: "#55361a", belly: "#f1d9a8", eye: "#7fae3c", nose: "#b5583c", inner: "#e8b090" },
  },
  sphynx: {
    id: "sphynx", name: "Сфинкс",
    body: [6, 6, 11], head: [8, 7, 6], leg: 5, ears: "huge", pattern: "hairless", tailFluff: 0,
    colors: { base: "#e7baa7", secondary: "#cf9c8a", belly: "#efcab9", eye: "#5aa0c8", nose: "#c27f6c", inner: "#d99484" },
  },
  fold: {
    id: "fold", name: "Вислоухая",
    body: [7, 6, 11], head: [9, 8, 6], leg: 4, ears: "folded", pattern: "bicolor", tailFluff: 1,
    colors: { base: "#a9a39c", secondary: "#8d877f", belly: "#f6f2ea", eye: "#e5a93b", nose: "#c98d84", inner: "#d9aaa2" },
  },
  persian: {
    id: "persian", name: "Персидская",
    body: [9, 7, 12], head: [10, 8, 6], leg: 3, ears: "round", pattern: "solid", tailFluff: 1, mane: true, flatFace: true,
    colors: { base: "#efe6d6", secondary: "#d8c7ab", belly: "#f7f1e6", eye: "#d1782a", nose: "#c98d84", inner: "#e2b6aa" },
  },
};

/** Scenario cast → breed. */
export const CAST_BREED: Record<string, BreedId> = {
  kotlid: "kotlid", boris: "mainecoon", sima: "siamese", tim: "british", ryzhik: "bengal", osya: "sphynx", frosya: "fold", arkady: "persian",
};

const hash = (x: number, y: number, z: number) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export type CatParts = {
  body: Voxel[];
  head: Voxel[];
  eyes: Voxel[];
  earL: Voxel[];
  earR: Voxel[];
  legs: Voxel[];
  tail: Voxel[][];
  /** pivots in voxel coordinates (world = voxel × VOXEL) */
  pivots: { head: [number, number, number]; earL: [number, number, number]; earR: [number, number, number]; tail: [number, number, number]; eyes: [number, number, number] };
  /** box geometry (voxel coordinates) that accessories are fitted to */
  frame: CatFrame;
  height: number;
};

export type CatFrame = {
  /** head box: origin corner + size */
  head: { x0: number; y0: number; z0: number; w: number; h: number; d: number };
  /** body box (legs below y0) */
  body: { x0: number; y0: number; z0: number; w: number; h: number; l: number };
  /** first free layer in front of the head, row of the eyes, half-distance between the eyes */
  faceZ: number;
  eyeY: number;
  eyeDX: number;
  /** first layer above the head (where the ears start) */
  earY: number;
  /** width of the tail cross-section (2 or 3) */
  tailWidth: number;
};

export function resolveColors(spec: CatSpec) {
  const b = BREEDS[spec.breed];
  return { ...b.colors, ...(spec.coat ?? {}), eye: spec.eyes ?? b.colors.eye };
}

export function buildCat(spec: CatSpec): CatParts {
  const br = BREEDS[spec.breed];
  const c = resolveColors(spec);
  const [bw, bh, bl] = br.body;
  const [hw, hh, hd] = br.head;
  const leg = br.leg;
  const x0 = -Math.floor(bw / 2);
  const z0 = -Math.floor(bl / 2);
  const bodyTop = leg + bh;

  const coat = (x: number, y: number, z: number, region: "body" | "head" | "leg" | "tail" | "ear"): string => {
    const lowerHalf = y < leg + Math.floor(bh / 2);
    switch (br.pattern) {
      case "tuxedo":
        if (region === "body" && z >= z0 + bl - 3 && !lowerHalf && Math.abs(x) <= 1) return c.belly; // shirt front
        if (region === "body" && y === leg && Math.abs(x) <= 1) return c.belly;
        if (region === "leg" && y <= 1) return c.belly; // white socks
        return c.base;
      case "tabby":
        if (region === "body" && y === leg) return c.belly;
        return (region === "body" || region === "tail" || region === "head") && (z + (region === "head" ? y : 0)) % 3 === 0 ? c.secondary : c.base;
      case "colorpoint":
        return region === "leg" || region === "tail" || region === "ear" ? c.secondary : c.base;
      case "rosette":
        if (region === "body" && y === leg) return c.belly;
        return region !== "ear" && hash(x, y, z) > 0.78 ? c.secondary : c.base;
      case "hairless":
        return (region === "body" || region === "head") && y % 4 === 0 && hash(x, y, z) > 0.4 ? c.secondary : c.base;
      case "bicolor":
        return region === "leg" || (region === "body" && lowerHalf) ? c.belly : c.base;
      default:
        return region === "body" && y === leg ? c.belly : (x * 7 + y * 3 + z) % 11 === 0 ? c.secondary : c.base;
    }
  };

  const body: Voxel[] = [];
  box(body, [x0, leg, z0], [bw, bh, bl], (x, y, z) => coat(x, y, z, "body"));
  if (br.mane) box(body, [x0 - 1, bodyTop - 4, z0 + bl - 3], [bw + 2, 4, 3], () => c.belly);
  if (br.id === "kotlid") {
    // Котлид's coral bow tie, just under the chin on the shirt front
    const ty = bodyTop - 3;
    const tz = z0 + bl;
    for (const [bx, by] of [[-2, 0], [-2, 1], [-1, 0], [1, 0], [2, 0], [2, 1], [-2, -1], [2, -1]]) body.push({ x: bx, y: ty + by, z: tz, color: "#df6a42" });
    body.push({ x: 0, y: ty, z: tz, color: "#b94a2c" });
  }

  const legs: Voxel[] = [];
  const legX = [x0, x0 + bw - 2];
  const legZ = [z0, z0 + bl - 2];
  for (const lx of legX) for (const lz of legZ) box(legs, [lx, 0, lz], [2, leg, 2], (x, y, z) => coat(x, y, z, "leg"));

  // head sits on the front-top corner of the body, protruding forward
  const hx0 = -Math.floor(hw / 2);
  const hy0 = bodyTop - 2;
  const hz0 = z0 + bl - 3;
  const head: Voxel[] = [];
  box(head, [hx0, hy0, hz0], [hw, hh, hd], (x, y, z) => coat(x, y, z, "head"));
  const faceZ = hz0 + hd; // first layer in front of the head
  // muzzle (a short snout unless the breed has a flat face)
  const muzzleColor = br.pattern === "tuxedo" || br.pattern === "bicolor" ? c.belly : br.pattern === "colorpoint" ? c.secondary : c.belly;
  if (!br.flatFace) box(head, [-2, hy0, faceZ], [4, 2, 1], () => muzzleColor);
  if (br.pattern === "tuxedo") box(head, [-1, hy0 + 2, faceZ - 1], [2, 4, 1], () => c.belly); // white blaze
  head.push({ x: 0, y: hy0 + 2, z: faceZ - (br.flatFace ? 0 : 0), color: c.nose }, { x: -1, y: hy0 + 2, z: faceZ, color: c.nose });

  // eyes: a separate thin layer so they can blink (scale on y)
  const eyeY = hy0 + Math.floor(hh / 2);
  const eyeDX = Math.max(2, Math.floor(hw / 4));
  const eyes: Voxel[] = [];
  for (const sx of [-1, 1]) {
    const ex = sx < 0 ? -eyeDX - 1 : eyeDX - 1;
    box(eyes, [ex, eyeY, faceZ], [2, 2, 1], (x) => (x === (sx < 0 ? ex + 1 : ex) ? "#141220" : c.eye));
  }

  // ears
  const earY = hy0 + hh;
  const makeEar = (sx: number): Voxel[] => {
    const out: Voxel[] = [];
    const ex = sx < 0 ? hx0 + 1 : hx0 + hw - 3;
    const ez = hz0 + Math.floor(hd / 2) - 1;
    const outer = br.pattern === "colorpoint" ? c.secondary : br.pattern === "tuxedo" ? c.base : c.base;
    switch (br.ears) {
      case "pointy":
      case "tufted":
        box(out, [ex, earY, ez], [2, 2, 2], () => outer);
        out.push({ x: ex + (sx < 0 ? 0 : 1), y: earY + 2, z: ez, color: outer });
        out.push({ x: ex + (sx < 0 ? 1 : 0), y: earY + 1, z: ez + 1, color: c.inner }); // inner ear on the front face
        if (br.ears === "tufted") out.push({ x: ex + (sx < 0 ? 0 : 1), y: earY + 3, z: ez, color: c.secondary });
        break;
      case "huge":
        box(out, [ex - (sx < 0 ? 1 : 0), earY, ez], [3, 3, 1], () => outer);
        box(out, [ex + (sx < 0 ? 0 : 1) - (sx < 0 ? 0 : 0), earY + 3, ez], [2, 1, 1], () => outer);
        out.push({ x: ex + (sx < 0 ? 0 : 1), y: earY + 1, z: ez, color: c.inner });
        break;
      case "round":
        box(out, [ex, earY, ez], [2, 1, 2], () => outer);
        break;
      case "folded":
        box(out, [ex, earY, ez + 1], [2, 1, 2], () => outer);
        break;
    }
    return out;
  };

  // tail: three segments rising from the back, each built along −z from its own pivot
  const tailPivot: [number, number, number] = [0, bodyTop - 2, z0];
  const tw = br.tailFluff ? 3 : 2;
  const tail: Voxel[][] = [0, 1, 2].map((i) => {
    const seg: Voxel[] = [];
    box(seg, [-Math.floor(tw / 2), -1, -3], [tw, tw, 3], (x, y, z) => {
      if (br.pattern === "tuxedo" && i === 2 && z === -3) return c.base;
      return coat(x, y + i * 7, z - i * 3, "tail");
    });
    return seg;
  });

  return {
    body,
    head,
    eyes,
    earL: makeEar(-1),
    earR: makeEar(1),
    legs,
    tail,
    pivots: {
      head: [0, hy0, hz0 + Math.floor(hd / 2)],
      earL: [hx0 + 2, earY, hz0 + Math.floor(hd / 2)],
      earR: [hx0 + hw - 2, earY, hz0 + Math.floor(hd / 2)],
      tail: tailPivot,
      eyes: [0, eyeY + 1, faceZ],
    },
    frame: {
      head: { x0: hx0, y0: hy0, z0: hz0, w: hw, h: hh, d: hd },
      body: { x0, y0: leg, z0, w: bw, h: bh, l: bl },
      faceZ,
      eyeY,
      eyeDX,
      earY,
      tailWidth: tw,
    },
    height: earY + 4,
  };
}
