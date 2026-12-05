import { describe, expect, it } from "vitest";
import { ACCESSORIES, ACCESSORY_KEYS, ACCESSORY_SLOTS, ACCESSORY_VOXEL_BUDGET, buildAccessory, occupiedCells, sanitizeLoadout } from "./accessories";
import { BREED_IDS, buildCat } from "./cat";
import { meshVoxels } from "./mesher";
import { accessorySprite } from "./sprite";

const cases = BREED_IDS.flatMap((breed) => ACCESSORY_KEYS.map((key) => [breed, key] as const));

describe("voxel accessories", () => {
  it("registers at least ten items covering every slot", () => {
    expect(ACCESSORY_KEYS.length).toBeGreaterThanOrEqual(10);
    for (const slot of ACCESSORY_SLOTS) expect(ACCESSORY_KEYS.some((k) => ACCESSORIES[k].slot === slot)).toBe(true);
  });

  it.each(cases)("%s × %s: builds deterministically, within budget, never inside the cat", (breed, key) => {
    const cat = buildCat({ breed });
    const a = buildAccessory(key, cat);
    const b = buildAccessory(key, buildCat({ breed }));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.voxels.length).toBeGreaterThanOrEqual(6); // carving must not eat the item
    expect(a.voxels.length).toBeLessThanOrEqual(ACCESSORY_VOXEL_BUDGET);
    const taken = occupiedCells(cat, a.attach);
    for (const p of a.voxels) {
      expect(taken.has(`${p.x},${p.y},${p.z}`)).toBe(false);
      expect(p.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(new Set(a.voxels.map((p) => `${p.x},${p.y},${p.z}`)).size).toBe(a.voxels.length);
  });

  it.each(cases)("%s × %s: sits on the cat (touches it or hovers at most a voxel away)", (breed, key) => {
    const cat = buildCat({ breed });
    const a = buildAccessory(key, cat);
    const taken = occupiedCells(cat, a.attach);
    const near = a.voxels.some((p) => {
      for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) if (taken.has(`${p.x + dx},${p.y + dy},${p.z + dz}`)) return true;
      return false;
    });
    expect(near).toBe(true);
    // and inside a sane envelope around the cat (no item floating off into space)
    for (const p of a.voxels) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(10);
      expect(p.y).toBeGreaterThanOrEqual(a.attach === "tail" ? -8 : 0);
      expect(p.y).toBeLessThanOrEqual(cat.height + 4);
    }
  });

  it.each(BREED_IDS)("%s fully dressed stays within the triangle budget", (breed) => {
    const cat = buildCat({ breed });
    const pick = ["cape", "crown", "shades", "scarf", "ribbon"] as const;
    const parts = [cat.body, cat.head, cat.eyes, cat.earL, cat.earR, cat.legs, ...cat.tail, ...pick.map((k) => buildAccessory(k, cat).voxels)];
    const triangles = parts.reduce((s, p) => s + meshVoxels(p, 0.1).indices.length / 3, 0);
    expect(triangles).toBeLessThan(9000);
  });

  it("sanitizes stored loadouts: unknown keys and wrong slots are dropped", () => {
    expect(sanitizeLoadout({ head: "cap", eyes: "crown", neck: "nope", back: 3, tail: "bell" })).toEqual({ head: "cap", tail: "bell" });
    expect(sanitizeLoadout(null)).toEqual({});
    expect(sanitizeLoadout({ head: "__proto__" })).toEqual({});
  });
});

describe("accessory sprites (2D icons)", () => {
  it.each(ACCESSORY_KEYS)("%s projects to a small, deterministic pixel icon", (key) => {
    const a = accessorySprite(key);
    expect(JSON.stringify(a)).toBe(JSON.stringify(accessorySprite(key)));
    expect(a.runs.length).toBeGreaterThan(0);
    expect(a.width).toBeLessThanOrEqual(24);
    expect(a.height).toBeLessThanOrEqual(24);
    for (const r of a.runs) {
      expect(r.x + r.w).toBeLessThanOrEqual(a.width);
      expect(r.y).toBeLessThan(a.height);
    }
  });
});
