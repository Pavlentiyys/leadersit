import { describe, expect, it } from "vitest";
import { BREED_IDS, buildCat, catSpec } from "./cat";
import { meshVoxels } from "./mesher";

describe("voxel cats", () => {
  it.each(BREED_IDS)("%s builds deterministically and within the triangle budget", (breed) => {
    const a = buildCat({ breed });
    const b = buildCat({ breed });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const parts = [a.body, a.head, a.eyes, a.earL, a.earR, a.legs, ...a.tail];
    const triangles = parts.reduce((s, p) => s + meshVoxels(p, 0.1).indices.length / 3, 0);
    expect(triangles).toBeGreaterThan(200);
    expect(triangles).toBeLessThan(6000); // ≤ ~12 meshes, a few thousand tris per cat
  });

  it("culls hidden faces: a solid 3×3×3 block emits only its 54 outer quads", () => {
    const v = [];
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) v.push({ x, y, z, color: "#ffffff" });
    expect(meshVoxels(v, 1).indices.length / 6).toBe(54);
  });

  it("validates stored specs", () => {
    expect(catSpec.safeParse({ breed: "kotlid", eyes: "#3c6bb3" }).success).toBe(true);
    expect(catSpec.safeParse({ breed: "dragon" }).success).toBe(false);
    expect(catSpec.safeParse({ breed: "kotlid", eyes: "red" }).success).toBe(false);
  });
});
