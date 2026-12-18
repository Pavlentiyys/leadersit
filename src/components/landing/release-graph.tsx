"use client";
import { gsap } from "gsap";
import { useEffect, useRef } from "react";

/*
 * The landing's ground: a team's branch graph. Every teammate is a lane that forks from main,
 * commits, and merges back; each merge that crosses the «now» line is a release, marked with a ring.
 * Leadership in IT, drawn as what it produces: many branches landing in one release.
 * The pattern is periodic (all branches merged at its seam), so it scrolls forever without a jump.
 */

type Branch = { lane: number; from: number; to: number; commits: number[] };

const PERIOD = 48; // columns in one tile of the pattern

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pattern(seed: number, lanes: number, main: number): Branch[] {
  const r = rng(seed);
  const out: Branch[] = [];
  for (let lane = 0; lane < lanes; lane++) {
    if (lane === main) continue;
    let c = 1 + Math.floor(r() * 5);
    while (c < PERIOD - 6) {
      const len = 4 + Math.floor(r() * 9);
      const to = Math.min(PERIOD - 1, c + len);
      const commits: number[] = [];
      for (let k = c + 1; k < to; k++) if (r() < 0.55) commits.push(k);
      out.push({ lane, from: c, to, commits });
      c = to + 2 + Math.floor(r() * 6);
    }
  }
  return out;
}

export function ReleaseGraph({
  seed = 7,
  className = "",
  density = "full",
}: {
  seed?: number;
  className?: string;
  /** `quiet` thins the lines for grounds that carry more text */
  density?: "full" | "quiet";
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const css = getComputedStyle(canvas);
    const col = (v: string) => css.getPropertyValue(v).trim();
    const C = { main: col("--on-ink"), coral: col("--coral"), saffron: col("--saffron"), glacial: col("--glacial"), tide: col("--tide"), ground: col("--ink-pool") };
    const laneColors = [C.glacial, C.saffron, C.coral, C.glacial, C.tide, C.saffron, C.coral, C.glacial];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const alphaScale = density === "quiet" ? 0.6 : 1;

    let w = 0;
    let h = 0;
    let lanes = 7;
    let main = 4;
    let dx = 56;
    let branches: Branch[] = [];
    const laneY = (l: number) => h * (0.1 + (0.8 * l) / (lanes - 1));

    function layout() {
      const rect = canvas!.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = rect.width;
      h = rect.height;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      lanes = h < 520 ? 6 : 8;
      // the release line runs low, under the hero's actions; on a quiet card it runs high, above the copy
      main = density === "quiet" ? 1 : lanes - 2;
      dx = w < 640 ? 38 : w < 1100 ? 48 : 58;
      branches = pattern(seed, lanes, main);
    }

    // x fades in from the left so the copy that sits there stays legible
    const fade = (x: number) => Math.max(0.08, Math.min(1, (x / w - 0.28) / 0.4)) * alphaScale;
    // on phones the copy spans the width, so the upper lanes stay faint instead
    const fadeY = (y: number) =>
      density === "quiet" ? Math.max(0.05, Math.min(1, (0.6 - y / h) / 0.18)) : w < 768 ? Math.max(0.06, Math.min(1, (y / h - 0.58) / 0.16)) : 1;
    const state = { shift: 0, reveal: reduce ? 1 : 0 };
    const pulses: { x: number; born: number }[] = [];
    const now = () => w * 0.78;

    function draw(t: number) {
      ctx!.clearRect(0, 0, w, h);
      const tile = PERIOD * dx;
      const revealX = state.reveal * (w + 40);
      ctx!.lineCap = "round";
      ctx!.lineJoin = "round";
      const ym = laneY(main);
      // main: the release line
      // drawn in short runs so it fades under the copy on the left like the branches do
      ctx!.strokeStyle = C.main;
      ctx!.lineWidth = 2.5;
      const run = 24;
      ctx!.lineCap = "butt"; // round caps would double the alpha at every joint
      for (let x = 0; x < Math.min(w, revealX); x += run) {
        ctx!.globalAlpha = 0.55 * fade(x + run / 2);
        ctx!.beginPath();
        ctx!.moveTo(x, ym);
        ctx!.lineTo(Math.min(x + run, revealX, w), ym);
        ctx!.stroke();
      }
      ctx!.lineCap = "round";

      for (let rep = -1; rep <= Math.ceil(w / tile) + 1; rep++) {
        const ox = rep * tile - (state.shift % tile);
        for (const b of branches) {
          const x0 = ox + b.from * dx;
          const x1 = ox + b.to * dx;
          if (x1 < -dx || x0 > w + dx || x0 > revealX) continue;
          const y = laneY(b.lane);
          const color = laneColors[b.lane % laneColors.length];
          const end = Math.min(x1, revealX);
          ctx!.strokeStyle = color;
          ctx!.lineWidth = 2;
          ctx!.globalAlpha = 0.75 * fade((x0 + end) / 2) * fadeY(y);
          ctx!.beginPath();
          ctx!.moveTo(x0, ym);
          ctx!.bezierCurveTo(x0 + dx * 0.5, ym, x0 + dx * 0.5, y, x0 + dx, y);
          ctx!.lineTo(Math.max(x0 + dx, end - dx), y);
          if (x1 <= revealX) ctx!.bezierCurveTo(x1 - dx * 0.5, y, x1 - dx * 0.5, ym, x1, ym);
          ctx!.stroke();
          // commits
          for (const k of b.commits) {
            const cx = ox + k * dx;
            if (cx > revealX || cx < -8 || cx > w + 8) continue;
            ctx!.globalAlpha = fade(cx) * fadeY(y);
            ctx!.fillStyle = C.ground;
            ctx!.beginPath();
            ctx!.arc(cx, y, 4.5, 0, Math.PI * 2);
            ctx!.fill();
            ctx!.lineWidth = 2;
            ctx!.stroke();
          }
          // the merge commit on main
          if (x1 <= revealX && x1 > -8 && x1 < w + 8) {
            ctx!.globalAlpha = fade(x1);
            ctx!.fillStyle = C.main;
            ctx!.beginPath();
            ctx!.arc(x1, ym, 5.5, 0, Math.PI * 2);
            ctx!.fill();
          }
        }
      }
      // releases: rings that open where a merge crosses «now»
      for (let i = pulses.length - 1; i >= 0; i--) {
        const age = (t - pulses[i].born) / 1.6;
        if (age >= 1) {
          pulses.splice(i, 1);
          continue;
        }
        ctx!.globalAlpha = (1 - age) * 0.9 * alphaScale;
        ctx!.strokeStyle = C.coral;
        ctx!.lineWidth = 2;
        ctx!.beginPath();
        ctx!.arc(pulses[i].x, ym, 6 + age * 34, 0, Math.PI * 2);
        ctx!.stroke();
      }
      ctx!.globalAlpha = 1;
    }

    let last = -1;
    let visible = true;
    const speed = 16; // px per second: work keeps moving, never rushing
    const tick = (time: number, delta: number) => {
      if (!visible) return;
      const before = state.shift;
      state.shift += (speed * delta) / 1000;
      // a merge column crossing «now» since the last frame is a release
      const tile = PERIOD * dx;
      for (const b of branches) {
        for (let rep = -1; rep <= Math.ceil(w / tile) + 1; rep++) {
          const xBefore = rep * tile - (before % tile) + b.to * dx;
          const xAfter = rep * tile - (state.shift % tile) + b.to * dx;
          if (xBefore >= now() && xAfter < now() && Math.abs(xBefore - xAfter) < dx) pulses.push({ x: now(), born: time });
        }
      }
      draw(time);
      last = time;
    };

    layout();
    const ro = new ResizeObserver(() => {
      layout();
      draw(last < 0 ? 0 : last);
    });
    ro.observe(canvas);

    if (reduce) {
      draw(0);
      return () => ro.disconnect();
    }

    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    // the graph draws itself in from the left once, then keeps working
    const intro = gsap.to(state, { reveal: 1, duration: 2.4, ease: "power2.out", delay: 0.15 });
    gsap.ticker.add(tick);
    return () => {
      intro.kill();
      gsap.ticker.remove(tick);
      io.disconnect();
      ro.disconnect();
    };
  }, [seed, density]);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none absolute inset-0 size-full ${className}`} />;
}
