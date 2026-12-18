import { describe, expect, it } from "vitest";
import { buildIslands, catIsland, chooseTier, currentIsland, idles, islandPositions, MAP_SLOTS, viewTier, type DeviceCaps, type MapModule } from "./map";
import { buildFlag, buildIsland, buildPadlock, buildSilhouette, desaturate, ISLAND_ACCENTS, mix } from "@/lib/voxel/island";

const strong: DeviceCaps = { webgl2: true, perfCaveat: false, cores: 8, memoryGb: 8, saveData: false, reducedMotion: false };

describe("chooseTier", () => {
  it("gives a capable device the full scene", () => {
    expect(chooseTier(strong)).toEqual({ tier: 2, ceiling: 2 });
  });
  it("falls back to 2D without WebGL2, and 3D can't be forced", () => {
    expect(chooseTier({ ...strong, webgl2: false })).toEqual({ tier: 0, ceiling: 0 });
  });
  it("drops to T1 on weak hardware or software rendering", () => {
    expect(chooseTier({ ...strong, cores: 2 })).toEqual({ tier: 1, ceiling: 1 });
    expect(chooseTier({ ...strong, memoryGb: 2 })).toEqual({ tier: 1, ceiling: 1 });
    expect(chooseTier({ ...strong, perfCaveat: true })).toEqual({ tier: 1, ceiling: 1 });
  });
  it("treats unknown cores/memory (Safari, Firefox) as capable", () => {
    expect(chooseTier({ ...strong, cores: null, memoryGb: null }).tier).toBe(2);
  });
  it("reduced motion caps the scene at T1 (no idle motion), even on strong hardware", () => {
    const c = chooseTier({ ...strong, reducedMotion: true });
    expect(c).toEqual({ tier: 1, ceiling: 1 });
    expect(idles(c.tier)).toBe(false);
    expect(idles(2)).toBe(true);
  });
  it("data saver and tiny devices start in 2D but may still switch to 3D", () => {
    expect(chooseTier({ ...strong, saveData: true })).toEqual({ tier: 0, ceiling: 2 });
    expect(chooseTier({ ...strong, memoryGb: 1 })).toEqual({ tier: 0, ceiling: 1 });
  });
});

describe("viewTier", () => {
  it("follows the automatic choice until the student picks a view", () => {
    expect(viewTier({ tier: 2, ceiling: 2 }, null)).toBe(2);
    expect(viewTier({ tier: 2, ceiling: 2 }, "2d")).toBe(0);
    expect(viewTier({ tier: 0, ceiling: 2 }, "3d")).toBe(2);
    expect(viewTier({ tier: 1, ceiling: 1 }, "3d")).toBe(1);
    expect(viewTier({ tier: 0, ceiling: 0 }, "3d")).toBe(0); // no WebGL: the toggle can't conjure it
  });
});

const mod = (order: number, over: Partial<MapModule> = {}): MapModule => ({
  slug: `m${order}`,
  order,
  title: `Тема ${order}`,
  access: { state: "open" },
  completed: false,
  best: null,
  inProgress: false,
  ...over,
});
const lockedPrev = (order: number): MapModule => mod(order, { access: { state: "locked-previous", previousOrder: order - 1 } });

describe("currentIsland", () => {
  it("is the first open module not yet completed", () => {
    expect(currentIsland([mod(1, { completed: true, best: 80 }), mod(2), lockedPrev(3)])).toBe(1);
    expect(currentIsland([mod(1), lockedPrev(2)])).toBe(0);
  });
  it("is the last completed one when everything open is done", () => {
    expect(currentIsland([mod(1, { completed: true, best: 70 }), mod(2, { completed: true, best: 90 })])).toBe(1);
    // the next module is waiting for its date: the cat stays on the last finished island
    const dated = mod(3, { access: { state: "locked-date", opensAt: new Date("2027-03-01T09:00:00Z") } });
    expect(currentIsland([mod(1, { completed: true, best: 70 }), mod(2, { completed: true, best: 90 }), dated])).toBe(1);
  });
  it("skips an open module that's already completed to find the next open one", () => {
    expect(currentIsland([mod(1, { completed: true, best: 60 }), mod(2, { completed: true, best: 60 }), mod(3)])).toBe(2);
  });
  it("is null when nothing is open or completed", () => {
    expect(currentIsland([mod(1, { access: { state: "locked-date", opensAt: new Date("2027-03-01T09:00:00Z") } })])).toBeNull();
    expect(currentIsland([])).toBeNull();
  });
});

describe("buildIslands", () => {
  it("fills every curriculum slot; unpublished ones are «скоро»", () => {
    const islands = buildIslands([mod(1, { completed: true, best: 86 }), lockedPrev(2)]);
    expect(islands).toHaveLength(MAP_SLOTS);
    expect(islands.map((i) => i.state)).toEqual(["done", "locked", "soon", "soon", "soon", "soon", "soon", "soon"]);
    expect(islands[0]).toMatchObject({ slug: "m1", best: 86, status: "Пройден · лучший балл 86" });
    expect(islands[1].status).toBe("Сначала пройди модуль 1");
    // an unpublished slot still shows the planned topic, not just its number
    expect(islands[2]).toMatchObject({ slug: null, title: "Agile и методологии разработки ПО" });
    expect(islands[4]).toMatchObject({ slug: null, title: "Как быть Scrum-мастером" });
  });
  it("explains a date lock with the date and keeps access exactly as the server said", () => {
    const islands = buildIslands([mod(1, { access: { state: "locked-date", opensAt: new Date("2027-03-01T09:00:00Z") } })]);
    expect(islands[0]).toMatchObject({ state: "locked", status: "Откроется 1 марта" });
  });
  it("marks attempts in progress and open modules", () => {
    const islands = buildIslands([mod(1, { inProgress: true }), mod(2, { inProgress: true, completed: true, best: 40 })]);
    expect(islands[0]).toMatchObject({ state: "open", status: "Попытка в процессе" });
    expect(islands[1]).toMatchObject({ state: "done", status: "Попытка в процессе · лучший балл 40" });
    expect(buildIslands([mod(1)])[0].status).toBe("Открыт — можно начинать");
  });
  it("grows past 8 slots if the curriculum does", () => {
    expect(buildIslands([mod(9)])).toHaveLength(9);
  });
  it("places the cat by slot, falling back to the first island", () => {
    const mods = [mod(1, { completed: true, best: 70 }), mod(2)];
    expect(catIsland(buildIslands(mods), mods)).toBe(1);
    const none = [mod(1, { access: { state: "locked-date", opensAt: new Date("2027-03-01T09:00:00Z") } })];
    expect(catIsland(buildIslands(none), none)).toBe(0);
  });
});

describe("islandPositions", () => {
  it("lays islands out along a path that recedes from the camera", () => {
    const p = islandPositions(8);
    expect(p).toHaveLength(8);
    for (let i = 1; i < p.length; i++) {
      expect(p[i][1]).toBeLessThan(p[i - 1][1]);
      expect(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])).toBeGreaterThan(3.5); // islands (r≈1.45) never touch
    }
    expect(p[0]).toEqual([0, 0]);
    expect(p[1][0]).toBeLessThan(0); // first bend goes left, away from the floating list
  });
});

describe("voxel islands", () => {
  it("builds a deterministic island with a walkable top at y = 0", () => {
    const a = buildIsland({ seed: 7, accent: ISLAND_ACCENTS[0] });
    expect(a).toEqual(buildIsland({ seed: 7, accent: ISLAND_ACCENTS[0] }));
    expect(a.length).toBeGreaterThan(300);
    expect(a.length).toBeLessThan(3000); // stays cheap to mesh
    expect(a.some((v) => v.x === 0 && v.z === 0 && v.y === 0)).toBe(true); // the cat has ground to stand on
    expect(Math.min(...a.map((v) => v.y))).toBeLessThan(-4); // tapers into a floating cone
  });
  it("washes a locked island out", () => {
    const open = buildIsland({ seed: 3, accent: ISLAND_ACCENTS[1] });
    const locked = buildIsland({ seed: 3, accent: ISLAND_ACCENTS[1], locked: true });
    expect(locked).toHaveLength(open.length);
    expect(locked.some((v, i) => v.color !== open[i].color)).toBe(true);
    expect(desaturate("#df6a42")).not.toBe("#df6a42");
    expect(desaturate("#808080", 1)).toMatch(/^#7[cd]7[ef]8[45]$/);
  });
  it("mixes colours", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#df6a42", "#df6a42", 0.3)).toBe("#df6a42");
  });
  it("silhouettes and markers are small", () => {
    expect(buildSilhouette(1).length).toBeLessThan(400);
    expect(buildPadlock().length).toBeGreaterThan(10);
    expect(buildFlag().length).toBeGreaterThan(10);
  });
});
