/**
 * The island map: which render tier a device gets, where the student's cat stands, and the
 * island list (the accessible source of truth the 3D scene only decorates).
 * Pure: no DOM, no three.js — the client reads device capabilities and passes them in.
 */
import { CURRICULUM, plannedTitle } from "@/content/curriculum";
import type { ModuleAccess } from "./progress";

/** One slot per planned module; unpublished ones show as distant «скоро» silhouettes, titled from the plan. */
export const MAP_SLOTS = CURRICULUM.length;

/* ───────────────────────── performance tiers ───────────────────────── */

/** T0 — no canvas (2D sheet grid), T1 — light 3D (dpr 1, no shadows, renders on demand), T2 — full 3D. */
export type Tier = 0 | 1 | 2;

export type DeviceCaps = {
  /** a WebGL2 context could be created */
  webgl2: boolean;
  /** WebGL2 only works with `failIfMajorPerformanceCaveat` off (software rendering, blocklisted GPU) */
  perfCaveat: boolean;
  /** navigator.hardwareConcurrency (null when the browser hides it) */
  cores: number | null;
  /** navigator.deviceMemory in GB (Chromium only; null elsewhere) */
  memoryGb: number | null;
  /** navigator.connection.saveData */
  saveData: boolean;
  /** prefers-reduced-motion: reduce */
  reducedMotion: boolean;
};

export type TierChoice = {
  /** what the map shows by default */
  tier: Tier;
  /** the best 3D tier this device can take when the student switches to «3D-вид» (0 = no 3D at all) */
  ceiling: Tier;
};

export function chooseTier(c: DeviceCaps): TierChoice {
  if (!c.webgl2) return { tier: 0, ceiling: 0 };
  const weak = c.perfCaveat || (c.cores !== null && c.cores < 4) || (c.memoryGb !== null && c.memoryGb < 4);
  // reduced motion caps the scene at T1: it renders on demand and nothing idles
  const ceiling: Tier = weak || c.reducedMotion ? 1 : 2;
  // data saver or a very small device: don't download three.js unless the student asks for it
  const tier: Tier = c.saveData || (c.memoryGb !== null && c.memoryGb <= 1) ? 0 : ceiling;
  return { tier, ceiling };
}

export type ViewPref = "2d" | "3d";

export const isViewPref = (v: unknown): v is ViewPref => v === "2d" || v === "3d";

/** The tier actually rendered: the student's saved toggle wins over the automatic choice. */
export function viewTier(choice: TierChoice, pref: ViewPref | null): Tier {
  if (pref === "2d") return 0;
  if (pref === "3d") return choice.ceiling;
  return choice.tier;
}

/** T2 idles (islands bob, the cat breathes) and renders every frame; T1 holds still and renders on demand. */
export const idles = (tier: Tier) => tier === 2;

/* ───────────────────────── islands ───────────────────────── */

export type IslandState = "open" | "done" | "locked" | "soon";

/** The slice of a module card the map needs (structurally a ModuleCard from listModules). */
export type MapModule = {
  slug: string;
  order: number;
  title: string;
  access: ModuleAccess;
  /** a graded attempt was submitted (the rule that opens the next module) */
  completed: boolean;
  best: number | null;
  inProgress: boolean;
};

export type Island = {
  /** 1-based curriculum slot */
  slot: number;
  /** null for an unpublished slot */
  slug: string | null;
  title: string;
  state: IslandState;
  best: number | null;
  /** one line for the list and the 3D tooltip: lock reason, best score, … */
  status: string;
};

const dateFmt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });

export function lockReason(access: ModuleAccess): string | null {
  if (access.state === "locked-date") return `Откроется ${dateFmt.format(access.opensAt)}`;
  if (access.state === "locked-previous") return `Сначала пройди модуль ${access.previousOrder}`;
  return null;
}

/**
 * Where the cat stands: the first open module not yet completed, else the last completed one.
 * Returns an index into `mods` (null when nothing is open or completed — e.g. M1 waits for its date).
 */
export function currentIsland(mods: readonly Pick<MapModule, "access" | "completed">[]): number | null {
  const next = mods.findIndex((m) => m.access.state === "open" && !m.completed);
  if (next >= 0) return next;
  for (let i = mods.length - 1; i >= 0; i--) if (mods[i].completed) return i;
  return null;
}

/** One island per curriculum slot: published modules by their order, the rest «скоро». */
export function buildIslands(mods: readonly MapModule[], slots = MAP_SLOTS): Island[] {
  const total = Math.max(slots, ...mods.map((m) => m.order));
  return Array.from({ length: total }, (_, i) => {
    const slot = i + 1;
    const m = mods.find((x) => x.order === slot);
    if (!m) return { slot, slug: null, title: plannedTitle(slot) ?? `Модуль ${slot}`, state: "soon" as const, best: null, status: "Скоро: модуль ещё готовится" };
    const reason = lockReason(m.access);
    if (reason) return { slot, slug: m.slug, title: m.title, state: "locked" as const, best: m.best, status: reason };
    const done = m.completed && m.best !== null;
    const status = m.inProgress
      ? `Попытка в процессе${done ? ` · лучший балл ${m.best}` : ""}`
      : done
        ? `Пройден · лучший балл ${m.best}`
        : "Открыт — можно начинать";
    return { slot, slug: m.slug, title: m.title, state: done ? ("done" as const) : ("open" as const), best: m.best, status };
  });
}

/** The island under the cat, as an index into `islands` (falls back to the first slot). */
export function catIsland(islands: readonly Island[], mods: readonly MapModule[]): number {
  const i = currentIsland(mods);
  if (i === null) return 0;
  const idx = islands.findIndex((x) => x.slot === mods[i].order);
  return idx >= 0 ? idx : 0;
}

/**
 * Island centres on an S-shaped path heading away from the camera (x, z in world units):
 * early modules are near, later ones recede into the haze.
 */
export function islandPositions(n: number, step = 4.4, swing = 2.6): [number, number][] {
  // the first bend goes left, away from the list that floats over the left of the scene on wide screens
  return Array.from({ length: n }, (_, i) => [Math.round(-Math.sin(i * 1.15) * swing * 100) / 100 || 0, -i * step || 0]);
}
