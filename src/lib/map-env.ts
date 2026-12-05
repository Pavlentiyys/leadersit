/**
 * Browser side of the map tiers: reads device capabilities once, keeps the student's
 * «2D-вид / 3D-вид» choice in localStorage, and exposes both as an external store
 * (useSyncExternalStore) so the server render and hydration stay consistent.
 */
import { chooseTier, isViewPref, type DeviceCaps, type TierChoice, type ViewPref } from "@/domain/map";

export const VIEW_PREF_KEY = "kotlid.map.view";

export type MapEnv = {
  choice: TierChoice;
  pref: ViewPref | null;
  reducedMotion: boolean;
  /** no hover (touch screens): the scene drops orbit controls so a finger still scrolls the page */
  touch: boolean;
  /** wide layout: the island list floats over the left of the scene */
  wide: boolean;
};

type Hardware = Omit<DeviceCaps, "reducedMotion">;

let hardware: Hardware | null = null;
let snapshot: MapEnv | null = null;
const listeners = new Set<() => void>();

function probeWebGL2(strict: boolean): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", strict ? { failIfMajorPerformanceCaveat: true } : undefined);
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext(); // give the probe context back right away
    return true;
  } catch {
    return false;
  }
}

function readHardware(): Hardware {
  if (hardware) return hardware;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const webgl2 = probeWebGL2(false);
  hardware = {
    webgl2,
    perfCaveat: webgl2 && !probeWebGL2(true),
    cores: typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : null,
    memoryGb: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    saveData: nav.connection?.saveData === true,
  };
  return hardware;
}

function readPref(): ViewPref | null {
  try {
    const v = window.localStorage.getItem(VIEW_PREF_KEY);
    return isViewPref(v) ? v : null;
  } catch {
    return null; // storage blocked (private mode, policies): fall back to the automatic choice
  }
}

const reducedQuery = () => window.matchMedia("(prefers-reduced-motion: reduce)");
const touchQuery = () => window.matchMedia("(hover: none), (pointer: coarse)");
const wideQuery = () => window.matchMedia("(min-width: 1024px)");

function compute(): MapEnv {
  const reducedMotion = reducedQuery().matches;
  return { choice: chooseTier({ ...readHardware(), reducedMotion }), pref: readPref(), reducedMotion, touch: touchQuery().matches, wide: wideQuery().matches };
}

function refresh() {
  snapshot = compute();
  for (const l of listeners) l();
}

export function getMapEnv(): MapEnv {
  if (!snapshot) snapshot = compute();
  return snapshot;
}

export function subscribeMapEnv(cb: () => void): () => void {
  listeners.add(cb);
  const queries = [reducedQuery(), touchQuery(), wideQuery()];
  const onStorage = (e: StorageEvent) => {
    if (e.key === VIEW_PREF_KEY) refresh();
  };
  for (const q of queries) q.addEventListener("change", refresh);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    for (const q of queries) q.removeEventListener("change", refresh);
    window.removeEventListener("storage", onStorage);
  };
}

export function setViewPref(pref: ViewPref) {
  try {
    window.localStorage.setItem(VIEW_PREF_KEY, pref);
  } catch {
    // not persisted, but still applied for this page
  }
  snapshot = { ...getMapEnv(), pref };
  for (const l of listeners) l();
}
