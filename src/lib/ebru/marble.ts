/**
 * Mathematical marbling (after Jaffer & Lu, "Mathematical Marbling", 2012).
 * Ink lives as closed polygons on a virtual bath. Every operation displaces ALL existing ink
 * and is irreversible — the same property the product teaches: a decision can't be undone.
 *
 *  - drop(c, r):   P' = C + (P − C)·√(1 + r²/|P − C|²)   (area-additive: r1² + r2² = one drop)
 *  - tine(a, m, z, c): P' = P + z·e^(−|d|/c)·m, d = distance of P from the line through a along m
 */

export type Vec = { x: number; y: number };
export type Blob = { color: string; pts: Vec[] };

const VERTS = 96;
const MAX_EDGE = 14; // px in bath units; longer edges get subdivided to keep curves smooth
const MAX_PTS_PER_BLOB = 2400;

export class Bath {
  blobs: Blob[] = [];
  constructor(
    public width: number,
    public height: number,
  ) {}

  /** Drop new pigment at c with radius r; all previous ink is pushed outward. */
  drop(c: Vec, r: number, color: string) {
    this.displaceRadial(c, r * r);
    const pts: Vec[] = [];
    for (let i = 0; i < VERTS; i++) {
      const a = (i / VERTS) * Math.PI * 2;
      pts.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
    }
    this.blobs.push({ color, pts });
  }

  /**
   * Grow an existing (last) drop from radius r0 to r1 — used to animate a drop exactly, since
   * radial displacement is area-additive. The new blob must already exist at radius r0.
   */
  grow(c: Vec, r0: number, r1: number) {
    const dA = r1 * r1 - r0 * r0;
    if (dA <= 0) return;
    const last = this.blobs[this.blobs.length - 1];
    for (const b of this.blobs) {
      if (b === last) continue;
      displaceRadialPts(b.pts, c, dA);
    }
    // the growing drop itself scales outward exactly
    const k = r1 / Math.max(r0, 1e-6);
    for (const p of last.pts) {
      p.x = c.x + (p.x - c.x) * k;
      p.y = c.y + (p.y - c.y) * k;
    }
  }

  /** Comb the bath along a segment from a in unit direction m with strength z and falloff c. */
  tine(a: Vec, m: Vec, z: number, c: number) {
    const n = { x: -m.y, y: m.x };
    for (const b of this.blobs) {
      for (const p of b.pts) {
        const d = Math.abs((p.x - a.x) * n.x + (p.y - a.y) * n.y);
        const along = (p.x - a.x) * m.x + (p.y - a.y) * m.y;
        // limit the comb to the stroke's neighbourhood along its own direction too
        const reach = Math.exp(-Math.max(0, Math.abs(along) - z * 2) / (c * 2));
        const f = z * Math.exp(-d / c) * reach;
        p.x += m.x * f;
        p.y += m.y * f;
      }
      refine(b);
    }
  }

  /** A full-length comb tine: an infinite line through a along m (classic gel-git / taraklı strokes). */
  combLine(a: Vec, m: Vec, z: number, c: number) {
    const n = { x: -m.y, y: m.x };
    for (const b of this.blobs) {
      for (const p of b.pts) {
        const d = Math.abs((p.x - a.x) * n.x + (p.y - a.y) * n.y);
        const f = z * Math.exp(-d / c);
        p.x += m.x * f;
        p.y += m.y * f;
      }
      refine(b);
    }
  }

  /** Smooth sinusoidal shear across the whole bath — the gentle wave of a dragged rake. */
  wave(axis: "x" | "y", amplitude: number, wavelength: number, phase = 0) {
    const k = (Math.PI * 2) / wavelength;
    for (const b of this.blobs) {
      for (const p of b.pts) {
        if (axis === "x") p.y += amplitude * Math.sin(p.x * k + phase);
        else p.x += amplitude * Math.sin(p.y * k + phase);
      }
      refine(b);
    }
  }

  private displaceRadial(c: Vec, r2: number) {
    for (const b of this.blobs) {
      displaceRadialPts(b.pts, c, r2);
      refine(b);
    }
  }

  /** Drop the oldest ink once it has been pushed far outside the bath (keeps cost bounded). */
  prune() {
    const m = Math.max(this.width, this.height) * 0.6;
    this.blobs = this.blobs.filter((b) =>
      b.pts.some((p) => p.x > -m && p.x < this.width + m && p.y > -m && p.y < this.height + m),
    );
  }

  /**
   * Paint the bath. `vein` strokes every pigment edge with a hairline, the thin light line
   * real ebru leaves where two floating colours meet.
   */
  draw(ctx: CanvasRenderingContext2D, ground: string, vein: string | null = "rgba(22,32,74,0.42)") {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.lineJoin = "round";
    ctx.lineWidth = 1;
    for (const b of this.blobs) {
      const pts = b.pts;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = b.color;
      ctx.fill();
      if (vein) {
        ctx.strokeStyle = vein;
        ctx.stroke();
      }
    }
  }
}

function displaceRadialPts(pts: Vec[], c: Vec, r2: number) {
  for (const p of pts) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d2 = dx * dx + dy * dy || 1e-6;
    const k = Math.sqrt(1 + r2 / d2);
    p.x = c.x + dx * k;
    p.y = c.y + dy * k;
  }
}

/** Subdivide stretched edges so outlines stay smooth as ink is pushed around. */
function refine(b: Blob) {
  const pts = b.pts;
  if (pts.length >= MAX_PTS_PER_BLOB) return;
  const out: Vec[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    out.push(p);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    if (dx * dx + dy * dy > MAX_EDGE * MAX_EDGE && out.length < MAX_PTS_PER_BLOB) {
      out.push({ x: p.x + dx / 2, y: p.y + dy / 2 });
    }
  }
  b.pts = out;
}

/** Small deterministic PRNG so a "sheet" is reproducible from a seed (e.g. a student's decisions). */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type SheetStyle = "rings" | "combed" | "stone";

/**
 * Compose a finished marbled sheet deterministically: a ring field of drops, optionally combed.
 * Used for module "sheets" and as the opening state of interactive baths.
 */
export function composeSheet(bath: Bath, seed: number, palette: string[], style: SheetStyle = "rings") {
  const rnd = mulberry32(seed);
  const { width: w, height: h } = bath;
  const unit = Math.min(w, h);
  const diag = Math.hypot(w, h);

  if (style === "stone") {
    // battal: a bath covered edge to edge by stones that crowd and flatten each other
    const count = Math.round(26 + (w * h) / (unit * unit) * 10);
    for (let i = 0; i < count; i++) {
      bath.drop({ x: rnd() * w, y: rnd() * h }, unit * (0.06 + rnd() * 0.11), palette[i % palette.length]);
    }
    bath.wave("x", unit * 0.025, unit * (0.7 + rnd() * 0.5), rnd() * 6);
    return;
  }

  // ring fields: a jittered grid of centres, each receiving several concentric drops
  const cols = Math.max(4, Math.round((w / unit) * 5));
  const rows = Math.max(4, Math.round((h / unit) * 5));
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = ((c + 0.5 + (rnd() - 0.5) * 0.8) / cols) * w;
      const cy = ((r + 0.5 + (rnd() - 0.5) * 0.8) / rows) * h;
      const base = (diag / (cols + rows)) * (0.42 + rnd() * 0.32);
      const rings = 3 + Math.floor(rnd() * 4);
      for (let k = 0; k < rings; k++) {
        bath.drop({ x: cx, y: cy }, base * (1 - k * 0.16), palette[(i + k) % palette.length]);
      }
      i++;
    }
  }

  // serpme: satellite drops sprinkled first, so the rake below pulls them into the field
  spatter(bath, rnd, palette, style === "combed" ? 30 : 60);

  // a rake drawn once across the bath turns rings into tongues and veins
  bath.wave(rnd() > 0.5 ? "x" : "y", unit * (0.03 + rnd() * 0.03), unit * (0.5 + rnd() * 0.4), rnd() * 6);

  if (style === "combed") {
    // taraklı: parallel tines alternating direction, then a gentle cross wave
    const spacing = unit * 0.16;
    let dir = 1;
    for (let y = spacing / 2; y < h; y += spacing) {
      bath.combLine({ x: 0, y }, { x: dir, y: 0 }, unit * 0.16, unit * 0.035);
      dir *= -1;
    }
    bath.wave("y", unit * 0.02, unit * 0.45, rnd() * 6);
  } else {
    // three loose stylus strokes for movement
    for (let s = 0; s < 3; s++) {
      const a = { x: rnd() * w, y: rnd() * h };
      const ang = rnd() * Math.PI;
      bath.combLine(a, { x: Math.cos(ang), y: Math.sin(ang) }, unit * 0.1, unit * 0.04);
    }
  }
}

/** Serpme: a last shake of small satellite drops sprinkled over the finished pattern. */
function spatter(bath: Bath, rnd: () => number, palette: string[], n: number) {
  const unit = Math.min(bath.width, bath.height);
  for (let i = 0; i < n; i++) {
    bath.drop({ x: rnd() * bath.width, y: rnd() * bath.height }, unit * (0.006 + rnd() * 0.016), palette[Math.floor(rnd() * palette.length)]);
  }
}
