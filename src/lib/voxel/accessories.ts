/**
 * Voxel accessories (shop skins, achievement rewards). Each one is a tiny builder fitted to the
 * cat's own box geometry (CatParts.frame), so the same key fits every breed: a cap sits on the
 * head whatever its width, a scarf hugs a maine coon's mane, glasses frame the eyes wherever they
 * are. Builders are pure and deterministic; any voxel that would land inside the cat is carved
 * away, so an accessory never z-fights with fur.
 *
 * Coordinates: "head" and "body" items use the cat's absolute voxel space (like CatParts.head /
 * CatParts.body); "tail" items use the local space of the tail tip segment (CatParts.tail[2]).
 */
import type { CatParts } from "./cat";
import { box, type Voxel } from "./mesher";

export const ACCESSORY_SLOTS = ["head", "eyes", "neck", "back", "tail"] as const;
export type AccessorySlot = (typeof ACCESSORY_SLOTS)[number];
/** which part of the rig the accessory moves with */
export type Attach = "head" | "body" | "tail";

/** voxel budget per accessory: keeps a fully dressed cat well under the triangle budget */
export const ACCESSORY_VOXEL_BUDGET = 260;

const C = {
  ink: "#1f2a63",
  inkDeep: "#141a45",
  coral: "#df6a42",
  coralDeep: "#b94a2c",
  saffron: "#e5a93b",
  gold: "#b9802a",
  tide: "#3c6bb3",
  tideDeep: "#2c4f8a",
  paper: "#f6f2ea",
  glacial: "#b4cfe0",
  rinse: "#1d1b24",
} as const;

type Builder = (cat: CatParts) => Voxel[];
type Def = { slot: AccessorySlot; attach: Attach; title: string; build: Builder };

const v = (x: number, y: number, z: number, color: string): Voxel => ({ x, y, z, color });

/* ───────── head ───────── */

const cap: Builder = ({ frame: f }) => {
  const h = f.head;
  const top = f.earY;
  const out: Voxel[] = [];
  box(out, [h.x0, top, h.z0], [h.w, 1, h.d], () => C.tide); // ears poke through (carved)
  box(out, [h.x0 + 1, top + 1, h.z0 + 1], [h.w - 2, 1, h.d - 2], () => C.tide);
  out.push(v(-1, top + 2, h.z0 + Math.floor(h.d / 2), C.saffron), v(0, top + 2, h.z0 + Math.floor(h.d / 2), C.saffron));
  box(out, [-3, top, f.faceZ], [6, 1, 2], () => C.ink); // the visor over the eyes
  return out;
};

const headphones: Builder = ({ frame: f }) => {
  const h = f.head;
  const top = f.earY;
  const bandZ = h.z0 + Math.floor(h.d / 2) - 2; // just behind the ears, whatever their shape
  const left = h.x0 - 1;
  const right = h.x0 + h.w;
  const out: Voxel[] = [];
  box(out, [h.x0, top, bandZ], [h.w, 1, 1], () => C.ink);
  for (const x of [left, right]) box(out, [x, f.eyeY + 2, bandZ], [1, top - f.eyeY - 1, 1], () => C.ink);
  // cups: coral shells with a paper cushion ring facing outwards
  for (const [x0, outer] of [[left - 1, left - 1], [right, right + 1]] as const)
    box(out, [x0, f.eyeY - 1, bandZ - 1], [2, 3, 3], (x, y, z) => (x === outer && y === f.eyeY && z === bandZ ? C.paper : C.coral));
  return out;
};

const partyHat: Builder = ({ frame: f }) => {
  const top = f.earY;
  const z0 = f.faceZ - 2; // in front of the ears
  const out: Voxel[] = [];
  box(out, [-2, top, z0], [4, 1, 2], () => C.saffron);
  box(out, [-1, top + 1, z0], [2, 1, 2], () => C.coral);
  box(out, [-1, top + 2, z0], [2, 1, 2], () => C.saffron);
  box(out, [-1, top + 3, z0 + 1], [2, 1, 1], () => C.coral);
  out.push(v(-1, top + 4, z0 + 1, C.paper), v(0, top + 4, z0 + 1, C.paper));
  return out;
};

const crown: Builder = ({ frame: f }) => {
  const top = f.earY;
  const front = f.faceZ - 1;
  const out: Voxel[] = [];
  for (let x = -3; x <= 2; x++) {
    const gem = x === -1 || x === 0 ? C.coral : x === -3 || x === 2 ? C.tide : C.saffron;
    out.push(v(x, top, front, gem), v(x, top, front - 1, C.gold));
  }
  for (const x of [-3, 2]) out.push(v(x, top + 1, front, C.saffron), v(x, top + 1, front - 1, C.gold));
  for (const x of [-1, 0]) out.push(v(x, top + 1, front, C.saffron), v(x, top + 2, front, C.saffron), v(x, top + 1, front - 1, C.gold));
  return out;
};

/* ───────── eyes (worn on the head, one layer in front of the eyes) ───────── */

const eyeXs = (f: CatParts["frame"]) => [-f.eyeDX - 1, f.eyeDX - 1]; // left x of each 2×2 eye

function temples(out: Voxel[], f: CatParts["frame"], color: string, ringOuter: [number, number]) {
  const h = f.head;
  const y = f.eyeY + 1;
  const z = f.faceZ + 1;
  for (let x = h.x0 - 1; x < ringOuter[0]; x++) out.push(v(x, y, z, color));
  for (let x = ringOuter[1] + 1; x <= h.x0 + h.w; x++) out.push(v(x, y, z, color));
  for (const x of [h.x0 - 1, h.x0 + h.w]) box(out, [x, y, f.faceZ - 3], [1, 1, 4], () => color);
}

const glasses: Builder = ({ frame: f }) => {
  const out: Voxel[] = [];
  const z = f.faceZ + 1;
  for (const ex of eyeXs(f))
    box(out, [ex - 1, f.eyeY - 1, z], [4, 4, 1], (_x, _y, _z, [ix, iy]) => {
      const edgeX = ix === 0 || ix === 3;
      const edgeY = iy === 0 || iy === 3;
      if (edgeX && edgeY) return null; // rounded corners
      return edgeX || edgeY ? C.ink : null; // hollow lens: the eyes show through
    });
  const [l, r] = eyeXs(f);
  temples(out, f, C.ink, [l - 1, r + 2]);
  return out;
};

const monocle: Builder = ({ frame: f }) => {
  const out: Voxel[] = [];
  const z = f.faceZ + 1;
  const ex = eyeXs(f)[1];
  box(out, [ex - 1, f.eyeY - 1, z], [4, 4, 1], (_x, _y, _z, [ix, iy]) => (ix === 0 || ix === 3 || iy === 0 || iy === 3 ? C.saffron : null));
  for (let y = f.eyeY - 2; y >= f.head.y0; y--) out.push(v(ex + 2, y, z, (f.eyeY - y) % 2 ? C.gold : C.saffron)); // the chain
  return out;
};

const shades: Builder = ({ frame: f }) => {
  const out: Voxel[] = [];
  const z = f.faceZ + 1;
  for (const ex of eyeXs(f)) {
    box(out, [ex - 1, f.eyeY, z], [4, 2, 1], (_x, _y, _z, [ix, iy]) => (ix === 2 && iy === 1 ? C.tide : C.rinse));
    box(out, [ex - 1, f.eyeY + 2, z], [4, 1, 1], () => C.inkDeep);
  }
  const [l, r] = eyeXs(f);
  temples(out, f, C.inkDeep, [l - 1, r + 2]);
  return out;
};

/* ───────── neck (worn on the body, under the chin) ───────── */

/** the chest the neck items rest against: rows below the head, its front plane and width */
function chest(cat: CatParts) {
  const b = cat.frame.body;
  const bodyTop = b.y0 + b.h;
  const rows = new Set([bodyTop - 7, bodyTop - 6, bodyTop - 5, bodyTop - 4, bodyTop - 3]);
  let front = b.z0 + b.l - 1;
  let minX = b.x0;
  let maxX = b.x0 + b.w - 1;
  for (const p of [...cat.body, ...cat.legs])
    if (rows.has(p.y)) {
      front = Math.max(front, p.z);
      if (p.z >= b.z0 + b.l - 4) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
      }
    }
  return { bodyTop, frontZ: front + 1, minX, maxX };
}

const scarf: Builder = (cat) => {
  const { bodyTop, frontZ, minX, maxX } = chest(cat);
  const out: Voxel[] = [];
  const stripe = (x: number) => ((x % 3) + 3) % 3 === 0;
  for (const y of [bodyTop - 4, bodyTop - 3]) {
    for (let x = minX - 1; x <= maxX + 1; x++) out.push(v(x, y, frontZ, stripe(x) ? C.saffron : C.coral));
    for (let z = frontZ - 4; z < frontZ; z++) out.push(v(minX - 1, y, z, C.coral), v(maxX + 1, y, z, C.coral));
  }
  // the loose end hanging over the chest
  for (let y = bodyTop - 5; y >= bodyTop - 8; y--) for (const x of [1, 2]) out.push(v(x, y, frontZ + 1, y === bodyTop - 8 ? C.saffron : C.coral));
  return out;
};

const coralBow: Builder = (cat) => {
  const { bodyTop, frontZ } = chest(cat);
  const yc = bodyTop - 4;
  const out: Voxel[] = [];
  for (const sx of [-1, 1]) {
    for (const dx of [2, 3]) for (const dy of [-1, 0, 1]) out.push(v(sx * dx, yc + dy, frontZ, dx === 3 && dy !== 0 ? C.coralDeep : C.coral));
    out.push(v(sx, yc, frontZ, C.coral));
  }
  out.push(v(0, yc, frontZ + 1, C.coralDeep), v(0, yc, frontZ, C.coralDeep));
  return out;
};

function cord(out: Voxel[], bodyTop: number, z: number, color: string) {
  out.push(v(-2, bodyTop - 3, z, color), v(2, bodyTop - 3, z, color), v(-1, bodyTop - 4, z, color), v(1, bodyTop - 4, z, color));
}

const lanyard: Builder = (cat) => {
  const { bodyTop, frontZ } = chest(cat);
  const out: Voxel[] = [];
  cord(out, bodyTop, frontZ, C.tide);
  box(out, [-1, bodyTop - 7, frontZ], [3, 3, 1], (x, y) => {
    if (y === bodyTop - 5) return C.tide; // the card's header band
    if (y === bodyTop - 6) return x === -1 ? C.coral : C.ink; // photo + name
    return C.paper;
  });
  return out;
};

const medal: Builder = (cat) => {
  const { bodyTop, frontZ } = chest(cat);
  const out: Voxel[] = [];
  cord(out, bodyTop, frontZ, C.coral);
  out.push(v(0, bodyTop - 5, frontZ, C.coralDeep));
  box(out, [-1, bodyTop - 8, frontZ], [3, 3, 1], (x, y) => (x === 0 && y === bodyTop - 7 ? C.gold : Math.abs(x) === 1 && y !== bodyTop - 7 ? C.gold : C.saffron));
  out.push(v(0, bodyTop - 7, frontZ + 1, C.saffron)); // a raised star in the middle
  return out;
};

/* ───────── back ───────── */

const cape: Builder = ({ frame: f }) => {
  const b = f.body;
  const bodyTop = b.y0 + b.h;
  const zEnd = b.z0 + b.l - 4; // stops behind the head and the mane
  const out: Voxel[] = [];
  box(out, [b.x0 - 1, bodyTop, b.z0], [b.w + 2, 1, zEnd - b.z0 + 1], (x, _y, z) => (z === zEnd && (x === b.x0 - 1 || x === b.x0 + b.w) ? C.saffron : C.coral));
  for (const x of [b.x0 - 1, b.x0 + b.w])
    for (let z = b.z0; z <= zEnd; z++) {
      const depth = z - b.z0 < 3 ? 4 : 3; // longer at the back: it flows
      for (let d = 1; d <= depth; d++) out.push(v(x, bodyTop - d, z, d === depth ? C.coralDeep : C.coral));
    }
  return out;
};

const backpack: Builder = ({ frame: f }) => {
  const b = f.body;
  const bodyTop = b.y0 + b.h;
  const zc = b.z0 + Math.floor((b.l - 3) / 2);
  const out: Voxel[] = [];
  box(out, [-2, bodyTop, zc - 1], [4, 3, 3], (_x, y) => (y === bodyTop + 2 ? C.tideDeep : C.tide));
  box(out, [-1, bodyTop, zc - 2], [2, 2, 1], () => C.saffron); // pocket
  out.push(v(-1, bodyTop + 3, zc, C.ink), v(0, bodyTop + 3, zc, C.ink)); // handle
  for (const x of [b.x0 - 1, b.x0 + b.w]) for (const y of [bodyTop - 1, bodyTop - 2]) out.push(v(x, y, zc, C.ink)); // straps
  for (let x = b.x0 - 1; x < -2; x++) out.push(v(x, bodyTop, zc, C.ink));
  for (let x = 2; x <= b.x0 + b.w; x++) out.push(v(x, bodyTop, zc, C.ink));
  return out;
};

/* ───────── tail (tip segment, local space) ───────── */

function tailRing(cat: CatParts, z: number, color: string) {
  const tw = cat.frame.tailWidth;
  const xa = -Math.floor(tw / 2);
  const xb = xa + tw - 1;
  const out: Voxel[] = [];
  for (let x = xa - 1; x <= xb + 1; x++) for (let y = -2; y <= tw - 1; y++) if (x < xa || x > xb || y < -1 || y > tw - 2) out.push(v(x, y, z, color));
  return { out, xa, xb, tw };
}

const ribbon: Builder = (cat) => {
  const { out, xa, xb, tw } = tailRing(cat, -2, C.coral);
  out.push(v(xa - 2, tw, -2, C.coral), v(xa - 1, tw, -2, C.coralDeep), v(xb + 1, tw, -2, C.coralDeep), v(xb + 2, tw, -2, C.coral));
  out.push(v(xa - 2, tw + 1, -2, C.coral), v(xb + 2, tw + 1, -2, C.coral));
  out.push(v(xa - 1, -3, -2, C.coral), v(xb + 1, -3, -1, C.coral)); // the two loose ends
  return out;
};

const bell: Builder = (cat) => {
  const { out, xa } = tailRing(cat, -2, C.tide);
  box(out, [xa, -5, -3], [2, 3, 2], (_x, y) => (y === -5 ? C.gold : C.saffron));
  out.push(v(xa, -6, -2, C.ink));
  return out;
};

/* ───────── registry ───────── */

export const ACCESSORIES = {
  cap: { slot: "head", attach: "head", title: "Кепка", build: cap },
  headphones: { slot: "head", attach: "head", title: "Наушники", build: headphones },
  "party-hat": { slot: "head", attach: "head", title: "Праздничный колпак", build: partyHat },
  crown: { slot: "head", attach: "head", title: "Корона вожака", build: crown },
  glasses: { slot: "eyes", attach: "head", title: "Круглые очки", build: glasses },
  monocle: { slot: "eyes", attach: "head", title: "Монокль", build: monocle },
  shades: { slot: "eyes", attach: "head", title: "Тёмные очки", build: shades },
  scarf: { slot: "neck", attach: "body", title: "Шарф", build: scarf },
  "coral-bow": { slot: "neck", attach: "body", title: "Коралловый бант", build: coralBow },
  lanyard: { slot: "neck", attach: "body", title: "Бейдж участника", build: lanyard },
  medal: { slot: "neck", attach: "body", title: "Медаль отличника", build: medal },
  cape: { slot: "back", attach: "body", title: "Плащ", build: cape },
  backpack: { slot: "back", attach: "body", title: "Рюкзак", build: backpack },
  ribbon: { slot: "tail", attach: "tail", title: "Лента на хвост", build: ribbon },
  bell: { slot: "tail", attach: "tail", title: "Бубенчик", build: bell },
} as const satisfies Record<string, Def>;

export type AccessoryKey = keyof typeof ACCESSORIES;
export const ACCESSORY_KEYS = Object.keys(ACCESSORIES) as AccessoryKey[];
export const isAccessoryKey = (k: unknown): k is AccessoryKey => typeof k === "string" && Object.hasOwn(ACCESSORIES, k);

/** What the cat wears: at most one accessory per slot. */
export type Loadout = Partial<Record<AccessorySlot, AccessoryKey>>;

const cellKey = (p: Voxel) => `${p.x},${p.y},${p.z}`;

/** Cells of the cat an accessory attached at `attach` must not overlap (at rest pose). */
export function occupiedCells(cat: CatParts, attach: Attach): Set<string> {
  const parts = attach === "tail" ? [cat.tail[2]] : [cat.body, cat.legs, cat.head, cat.eyes, cat.earL, cat.earR];
  return new Set(parts.flat().map(cellKey));
}

export type BuiltAccessory = { key: AccessoryKey; slot: AccessorySlot; attach: Attach; voxels: Voxel[] };

/** Build an accessory for this cat: deterministic, de-duplicated, carved out of the cat's own voxels. */
export function buildAccessory(key: AccessoryKey, cat: CatParts): BuiltAccessory {
  const def: Def = ACCESSORIES[key];
  const taken = occupiedCells(cat, def.attach);
  const cells = new Map<string, Voxel>();
  for (const p of def.build(cat)) {
    const k = cellKey(p);
    if (!taken.has(k)) cells.set(k, p);
  }
  return { key, slot: def.slot, attach: def.attach, voxels: [...cells.values()] };
}

/** Keep only known keys, each in its own slot (stored loadouts may outlive a renamed item). */
export function sanitizeLoadout(input: Partial<Record<string, unknown>> | null | undefined): Loadout {
  const out: Loadout = {};
  for (const slot of ACCESSORY_SLOTS) {
    const k = input?.[slot];
    if (isAccessoryKey(k) && ACCESSORIES[k].slot === slot) out[slot] = k;
  }
  return out;
}
