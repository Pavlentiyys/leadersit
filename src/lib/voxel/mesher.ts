/**
 * Minimal voxel mesher: emits only faces whose neighbour cell is empty (culled faces), with
 * vertex colours that bake a toy-like light (top brightest, sides graded, bottom darkest).
 * Output is plain arrays so it runs without three.js (unit tests) and feeds a BufferGeometry.
 */
export type Voxel = { x: number; y: number; z: number; color: string };

export type MeshData = { positions: Float32Array; normals: Float32Array; colors: Float32Array; indices: Uint32Array; voxels: number };

const FACES = [
  { n: [1, 0, 0], shade: 0.86, c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], shade: 0.78, c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { n: [0, 1, 0], shade: 1.0, c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], shade: 0.6, c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], shade: 0.93, c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { n: [0, 0, -1], shade: 0.72, c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
] as const;

const rgbCache = new Map<string, [number, number, number]>();
/** sRGB hex → linear RGB (three.js colour management expects linear vertex colours). */
function linear(hex: string): [number, number, number] {
  let v = rgbCache.get(hex);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    const toLin = (c: number) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    v = [toLin((n >> 16) & 255), toLin((n >> 8) & 255), toLin(n & 255)];
    rgbCache.set(hex, v);
  }
  return v;
}

const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

/** @param size edge length of one voxel in world units; @param origin voxel-space point mapped to (0,0,0) */
export function meshVoxels(input: Voxel[], size: number, origin: [number, number, number] = [0, 0, 0]): MeshData {
  // later voxels win when two land in the same cell (no duplicate, z-fighting faces)
  const cells = new Map<string, Voxel>();
  for (const v of input) cells.set(key(v.x, v.y, v.z), v);
  const voxels = [...cells.values()];
  const occupied = new Set(cells.keys());
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (const v of voxels) {
    const [r, g, b] = linear(v.color);
    for (const f of FACES) {
      if (occupied.has(key(v.x + f.n[0], v.y + f.n[1], v.z + f.n[2]))) continue;
      const base = pos.length / 3;
      for (const c of f.c) {
        pos.push((v.x + c[0] - origin[0]) * size, (v.y + c[1] - origin[1]) * size, (v.z + c[2] - origin[2]) * size);
        nor.push(f.n[0], f.n[1], f.n[2]);
        col.push(r * f.shade, g * f.shade, b * f.shade);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nor),
    colors: new Float32Array(col),
    indices: new Uint32Array(idx),
    voxels: voxels.length,
  };
}

/** Fill an axis-aligned box of voxels; `paint` decides each cell's colour (null = leave empty). */
export function box(
  out: Voxel[],
  from: [number, number, number],
  dims: [number, number, number],
  paint: (x: number, y: number, z: number, local: [number, number, number]) => string | null,
) {
  for (let ix = 0; ix < dims[0]; ix++)
    for (let iy = 0; iy < dims[1]; iy++)
      for (let iz = 0; iz < dims[2]; iz++) {
        const x = from[0] + ix, y = from[1] + iy, z = from[2] + iz;
        const c = paint(x, y, z, [ix, iy, iz]);
        if (c) out.push({ x, y, z, color: c });
      }
}
