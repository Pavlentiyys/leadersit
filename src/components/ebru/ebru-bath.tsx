"use client";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { Bath, composeSheet, mulberry32, type SheetStyle } from "@/lib/ebru/marble";
import { PIGMENT } from "./pigments";

export type EbruBathHandle = {
  /** Drop pigment at a point given in 0..1 bath coordinates (random point when omitted). */
  drop: (color: string, at?: { x: number; y: number }, size?: number) => void;
};

type Props = {
  seed: number;
  palette: readonly string[];
  style?: SheetStyle;
  ground?: string;
  /** Interactive baths accept pointer drops/combing and keyboard drops. */
  interactive?: boolean;
  /** Pigment used by pointer/keyboard drops. */
  pigment?: string;
  className?: string;
  label: string;
  ref?: Ref<EbruBathHandle>;
  onUserDrop?: () => void;
  /** Called while the user combs, with the stroke's unit direction. */
  onComb?: (dir: { x: number; y: number }) => void;
};

const DROP_MS = 520;

export function EbruBath({
  seed,
  palette,
  style = "rings",
  ground = PIGMENT.bath,
  interactive = false,
  pigment = PIGMENT.coral,
  className,
  label,
  ref,
  onUserDrop,
  onComb,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bathRef = useRef<Bath | null>(null);
  const frame = useRef<number | null>(null);
  const pigmentRef = useRef(pigment);
  const rnd = useRef(mulberry32(seed ^ 0x9e3779b9));
  const reduced = useRef(false);

  useEffect(() => {
    pigmentRef.current = pigment;
  }, [pigment]);

  const draw = () => {
    const canvas = canvasRef.current;
    const bath = bathRef.current;
    if (!canvas || !bath) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = canvas.width / bath.width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bath.draw(ctx, ground);
  };

  const scheduleDraw = () => {
    if (frame.current != null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      draw();
    });
  };

  const dropAt = (x: number, y: number, color: string, r: number) => {
    const bath = bathRef.current;
    if (!bath) return;
    if (reduced.current) {
      bath.drop({ x, y }, r, color);
      bath.prune();
      scheduleDraw();
      return;
    }
    const start = performance.now();
    const r0 = 0.5;
    bath.drop({ x, y }, r0, color);
    let prev = r0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DROP_MS);
      const eased = 1 - Math.pow(1 - t, 4); // exponential-ish ease-out: ink spreads fast, then settles
      const next = r0 + (r - r0) * eased;
      bath.grow({ x, y }, prev, next);
      prev = next;
      draw();
      if (t < 1) requestAnimationFrame(step);
      else bath.prune();
    };
    requestAnimationFrame(step);
  };

  useImperativeHandle(ref, () => ({
    drop(color, at, size) {
      const bath = bathRef.current;
      if (!bath) return;
      const p = at ?? { x: 0.2 + rnd.current() * 0.6, y: 0.2 + rnd.current() * 0.6 };
      const unit = Math.min(bath.width, bath.height);
      dropAt(p.x * bath.width, p.y * bath.height, color, unit * (size ?? 0.09 + rnd.current() * 0.05));
    },
  }));

  // Size the canvas to its box and compose the opening sheet.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastW = 0;
    let lastH = 0;
    const setup = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2) return;
      lastW = w;
      lastH = h;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const bath = new Bath(w, h);
      composeSheet(bath, seed, [...palette], style);
      bathRef.current = bath;
      draw();
    };
    setup();
    const ro = new ResizeObserver(setup);
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      if (frame.current != null) cancelAnimationFrame(frame.current);
      bathRef.current = null; // release ink (Activity-hidden routes re-run this effect)
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, style, ground, palette.join()]);

  // Pointer: tap = drop, drag = comb.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !interactive) return;
    let down: { x: number; y: number } | null = null;
    let last: { x: number; y: number } | null = null;
    let combing = false;
    const pos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      down = last = pos(e);
      combing = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!down || !last) return;
      const p = pos(e);
      const dx = p.x - last.x;
      const dy = p.y - last.y;
      const len = Math.hypot(dx, dy);
      if (!combing && Math.hypot(p.x - down.x, p.y - down.y) < 8) return;
      combing = true;
      if (len < 3) return;
      const bath = bathRef.current;
      if (!bath) return;
      const unit = Math.min(bath.width, bath.height);
      bath.tine(last, { x: dx / len, y: dy / len }, Math.min(len, 40) * 0.9, unit * 0.05);
      onComb?.({ x: dx / len, y: dy / len });
      last = p;
      scheduleDraw();
    };
    const onUp = (e: PointerEvent) => {
      if (down && !combing) {
        const p = pos(e);
        const bath = bathRef.current;
        if (bath) {
          const unit = Math.min(bath.width, bath.height);
          dropAt(p.x, p.y, pigmentRef.current, unit * (0.07 + rnd.current() * 0.05));
          onUserDrop?.();
        }
      }
      if (combing) bathRef.current?.prune();
      down = last = null;
      combing = false;
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive, onUserDrop, onComb]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={label}
      tabIndex={interactive ? 0 : undefined}
      style={{ touchAction: interactive ? "none" : undefined, cursor: interactive ? "crosshair" : undefined }}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              const bath = bathRef.current;
              if (!bath) return;
              const unit = Math.min(bath.width, bath.height);
              dropAt(bath.width * (0.25 + rnd.current() * 0.5), bath.height * (0.25 + rnd.current() * 0.5), pigmentRef.current, unit * 0.1);
              onUserDrop?.();
            }
          : undefined
      }
    />
  );
}
