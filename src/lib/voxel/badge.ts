/**
 * A flat 16×16 pixel portrait of a voxel cat — the leaderboard avatar. Same CatSpec, same breed
 * colours and markings as the 3D cat, but plain SVG rects: dozens of rows can show it without a
 * WebGL canvas each. Pure and deterministic; rendered by src/components/cat-badge.tsx.
 */
import { BREEDS, resolveColors, type CatSpec } from "./cat";

export const BADGE_GRID = 16;
export const DEFAULT_CAT: CatSpec = { breed: "kotlid" };
const PUPIL = "#141220";
const BOW = "#df6a42";
const BOW_KNOT = "#b94a2c";

/** One horizontal run of same-coloured pixels; outline runs are drawn translucent. */
export type BadgeRun = { x: number; y: number; w: number; color: string; outline?: true };
/** a soft ink-pool contour so pale coats (persian, siamese) still read on the bath tile */
export const BADGE_OUTLINE = "#1b2b66";

export function catBadgeRuns(spec: CatSpec | null | undefined): BadgeRun[] {
  const s = spec ?? DEFAULT_CAT;
  const br = BREEDS[s.breed];
  const c = resolveColors(s);
  const grid = new Map<string, string>();
  const put = (x: number, y: number, color: string) => {
    if (x >= 0 && x < BADGE_GRID && y >= 0 && y < BADGE_GRID) grid.set(`${x},${y}`, color);
  };
  const fill = (x0: number, y0: number, w: number, h: number, color: string) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, color);
  };
  /** left-side pixel and its mirror on the right */
  const pair = (x: number, y: number, color: string) => {
    put(x, y, color);
    put(BADGE_GRID - 1 - x, y, color);
  };

  // ears
  const ear = br.pattern === "colorpoint" ? c.secondary : c.base;
  switch (br.ears) {
    case "pointy":
    case "tufted":
      pair(3, 2, ear);
      for (const x of [3, 4]) pair(x, 3, ear);
      for (const x of [2, 3, 4, 5]) pair(x, 4, ear);
      for (const x of [3, 4]) pair(x, 4, c.inner);
      if (br.ears === "tufted") pair(3, 1, c.secondary);
      break;
    case "huge":
      pair(2, 1, ear);
      for (const x of [2, 3]) pair(x, 2, ear);
      for (const x of [2, 3, 4]) pair(x, 3, ear);
      for (const x of [1, 2, 3, 4, 5]) pair(x, 4, ear);
      for (const [x, y] of [[3, 3], [3, 4], [4, 4]]) pair(x, y, c.inner);
      break;
    case "round":
      for (const x of [3, 4]) pair(x, 3, ear);
      for (const x of [2, 3, 4, 5]) pair(x, 4, ear);
      pair(3, 4, c.inner);
      break;
    case "folded":
      for (const x of [3, 4, 5]) pair(x, 4, ear);
      pair(5, 4, c.secondary);
      break;
  }

  // shoulders, then the head over them (corners clipped for a softer block)
  fill(3, 13, 10, 1, c.base);
  fill(2, 14, 12, 2, c.base);
  fill(2, 5, 12, 8, c.base);
  for (const [x, y] of [[2, 5], [2, 12]]) pair(x, y, "");

  // markings
  switch (br.pattern) {
    case "tuxedo":
      fill(7, 5, 2, 5, c.belly); // white blaze
      fill(6, 13, 4, 3, c.belly); // shirt front
      break;
    case "tabby":
      for (const x of [5, 7]) pair(x, 5, c.secondary);
      pair(7, 6, c.secondary);
      for (const x of [2, 3]) pair(x, 10, c.secondary);
      pair(3, 14, c.secondary);
      fill(6, 14, 4, 2, c.belly);
      break;
    case "colorpoint":
      fill(5, 9, 6, 4, c.secondary); // the dark mask
      break;
    case "rosette":
      for (const [x, y] of [[3, 6], [6, 6], [3, 11], [3, 14], [4, 15]]) pair(x, y, c.secondary);
      fill(6, 14, 4, 2, c.belly);
      break;
    case "hairless":
      fill(6, 6, 4, 1, c.secondary); // forehead wrinkles
      pair(5, 7, c.secondary);
      break;
    case "bicolor":
      fill(4, 11, 8, 1, c.belly);
      fill(5, 10, 6, 1, c.belly);
      fill(4, 13, 8, 3, c.belly);
      break;
    default:
      fill(6, 14, 4, 2, c.belly);
  }
  if (br.mane) {
    fill(2, 13, 12, 1, c.belly); // ruff under the chin
    for (const y of [9, 10, 11, 12]) pair(1, y, c.belly);
  }

  // muzzle, nose, eyes
  const muzzle = br.pattern === "colorpoint" ? c.secondary : br.pattern === "hairless" ? c.base : c.belly;
  if (!br.flatFace) fill(6, 10, 4, 3, muzzle);
  else fill(6, 11, 4, 1, muzzle);
  fill(7, 10, 2, 1, c.nose);
  for (const y of [8, 9]) {
    for (const x of [3, 4]) pair(x, y, c.eye);
    pair(5, y, PUPIL);
  }

  if (br.id === "kotlid") {
    // Котлид's coral bow tie
    for (const x of [5, 6]) pair(x, 13, BOW);
    pair(5, 14, BOW);
    fill(7, 13, 2, 1, BOW_KNOT);
  }

  // contour: empty cells (one step outside the grid too) touching the cat on a side
  const filled = (x: number, y: number) => !!grid.get(`${x},${y}`);
  const contour = new Map<string, string>();
  for (let y = -1; y < BADGE_GRID; y++) // not under the shoulders: the portrait is cropped there
    for (let x = -1; x <= BADGE_GRID; x++)
      if (!filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) contour.set(`${x},${y}`, BADGE_OUTLINE);

  // merge into horizontal runs (blank cells were "cut" with an empty colour)
  const runs: BadgeRun[] = [];
  const collect = (cells: Map<string, string>, lo: number, hi: number, outline: boolean) => {
    for (let y = lo; y < hi; y++) {
      let x = lo;
      while (x < hi) {
        const color = cells.get(`${x},${y}`);
        if (!color) {
          x++;
          continue;
        }
        let w = 1;
        while (x + w < hi && cells.get(`${x + w},${y}`) === color) w++;
        runs.push(outline ? { x, y, w, color, outline: true } : { x, y, w, color });
        x += w;
      }
    }
  };
  collect(contour, -1, BADGE_GRID + 1, true);
  collect(grid, 0, BADGE_GRID, false);
  return runs;
}
