/**
 * Flat pixel icon of an accessory for shop cards and reward toasts — one WebGL preview per page
 * is plenty, the cards use an orthographic projection of the same voxels as inline SVG.
 * Everything is seen from the front except back items, which read better from the side.
 */
import { ACCESSORIES, buildAccessory, type AccessoryKey } from "./accessories";
import { buildCat } from "./cat";

export type SpriteRun = { x: number; y: number; w: number; color: string };
export type Sprite = { width: number; height: number; runs: SpriteRun[] };

const SIDE_VIEW = new Set(["back"]);
const SHADE = 0.82; // cells further from the viewer read a touch darker, for a hint of depth

function darken(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.round(((n >> s) & 255) * k).toString(16).padStart(2, "0");
  return `#${c(16)}${c(8)}${c(0)}`;
}

export function accessorySprite(key: AccessoryKey): Sprite {
  const def = ACCESSORIES[key];
  const { voxels } = buildAccessory(key, buildCat({ breed: "kotlid" }));
  const side = SIDE_VIEW.has(def.slot);
  // project: front view looks along −z (nearest = max z); side view looks along −x (nearest = max x)
  const cells = new Map<string, { u: number; y: number; depth: number; color: string }>();
  for (const p of voxels) {
    const u = side ? -p.z : p.x;
    const depth = side ? p.x : p.z;
    const k = `${u},${p.y}`;
    const cur = cells.get(k);
    if (!cur || depth > cur.depth) cells.set(k, { u, y: p.y, depth, color: p.color });
  }
  const all = [...cells.values()];
  const minU = Math.min(...all.map((c) => c.u));
  const maxU = Math.max(...all.map((c) => c.u));
  const minY = Math.min(...all.map((c) => c.y));
  const maxY = Math.max(...all.map((c) => c.y));
  const maxDepth = Math.max(...all.map((c) => c.depth));
  const width = maxU - minU + 1;
  const height = maxY - minY + 1;

  const grid = new Map<string, string>();
  for (const c of all) grid.set(`${c.u - minU},${maxY - c.y}`, c.depth < maxDepth - 1 ? darken(c.color, SHADE) : c.color);
  const runs: SpriteRun[] = [];
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      const color = grid.get(`${x},${y}`);
      if (!color) {
        x++;
        continue;
      }
      let w = 1;
      while (grid.get(`${x + w},${y}`) === color) w++;
      runs.push({ x, y, w, color });
      x += w;
    }
  }
  return { width, height, runs };
}
