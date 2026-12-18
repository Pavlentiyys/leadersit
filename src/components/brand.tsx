import type { Ref, SVGProps } from "react";

/* ——— Ring-language icons: every glyph is drawn from the drop mark's own rings. ——— */
type IconProps = SVGProps<SVGSVGElement> & { size?: number };
const ring = (p: IconProps) => ({ width: p.size ?? 24, height: p.size ?? 24, viewBox: "0 0 32 32", fill: "none", "aria-hidden": true as const });

/** A drop's trail running into its ring, with the way forward marked inside the ring. */
export function RingArrow({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <path d="M2 16h9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="20" cy="16" r="9" stroke="currentColor" strokeWidth="2.4" />
      <path d="M18 11.5l4.5 4.5-4.5 4.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Team: three drops pressing into each other. */
export function RingTeam({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <circle cx="11" cy="13" r="7" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="21" cy="13" r="7" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="16" cy="21" r="7" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="16" cy="16" r="2.2" fill="currentColor" />
    </svg>
  );
}

/** Board: drops travelling across three columns from left to right. */
export function RingBoard({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <path d="M4 5v22M16 5v22M28 5v22" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".45" />
      <circle cx="10" cy="10" r="3.4" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="10" cy="21" r="3.4" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="22" cy="16" r="3.8" fill="currentColor" />
    </svg>
  );
}

/** Chat: concentric ripples spreading from a voice. */
export function RingChat({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <circle cx="14" cy="14" r="10" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="14" cy="14" r="5.5" stroke="currentColor" strokeWidth="2.2" />
      <path d="M21 21l7 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/** Course: drops laid one after another along a path, the next one filled. */
export function RingCourse({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <path d="M9.5 21.5l4-3.5M18.5 14l3.5-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity=".55" />
      <circle cx="7" cy="24" r="3.6" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="16" cy="16" r="3.6" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="25" cy="8" r="4.2" fill="currentColor" />
    </svg>
  );
}

/** Rating: three drops resting at different heights, the highest one filled. */
export function RingRank({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <path d="M3 28h26" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="7.5" cy="20" r="3.8" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="16" cy="11" r="5" fill="currentColor" />
      <circle cx="24.5" cy="17" r="3.8" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

/** Shop: a coin — a drop pressed into a ring, with the mint's rim. */
export function RingShop({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <circle cx="16" cy="16" r="11.5" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="16" cy="16" r="7.5" stroke="currentColor" strokeWidth="1.6" opacity=".55" />
      <circle cx="16" cy="16" r="3.6" fill="currentColor" />
    </svg>
  );
}

/** Wardrobe: a hanger hooked on a small ring. */
export function RingWardrobe({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <circle cx="16" cy="7" r="3.4" stroke="currentColor" strokeWidth="2.2" />
      <path d="M16 10.4L4 23.5h24L16 10.4z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="16" cy="19.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

/** Profile: a head-drop resting on its shoulder ring — the student as a mark of their own. */
export function RingProfile({ size, ...p }: IconProps) {
  return (
    <svg {...ring({ size })} {...p}>
      <circle cx="16" cy="11" r="5.6" stroke="currentColor" strokeWidth="2.2" />
      <path d="M5 28c.8-5.6 5.4-9 11-9s10.2 3.4 11 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="11" r="2" fill="currentColor" />
    </svg>
  );
}

/** Mark: a dropped pigment with its rings — every decision leaves a ring. */
export function KotlidMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" {...props}>
      <circle cx="20" cy="20" r="19" fill="var(--ink-pool)" />
      <circle cx="20" cy="20" r="14.5" fill="var(--paper)" />
      <circle cx="20" cy="20" r="11.5" fill="var(--tide)" />
      <circle cx="20" cy="20" r="8" fill="var(--paper)" />
      <circle cx="20" cy="20" r="5.5" fill="var(--coral)" />
    </svg>
  );
}

/** `tone="light"` for dark grounds (the landing hero and closing band). */
export function Wordmark({ className = "", tone = "ink" }: { className?: string; tone?: "ink" | "light" }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <KotlidMark className="size-9 shrink-0" />
      <span className={`font-display text-[1.6rem] leading-none font-extrabold tracking-[-0.01em] ${tone === "light" ? "text-on-ink" : "text-ink-pool"}`}>
        CatHead
      </span>
    </span>
  );
}

/**
 * Котлид the mascot: a tuxedo cat in the same blocky grammar as the voxel 3D cats,
 * coral bow tie, saffron eyes; the long tail is the comb that combs the bath.
 */
export function TuxedoCat({
  className = "",
  title = "Кот Котлид в смокинге",
  tailRef,
}: {
  className?: string;
  title?: string;
  tailRef?: Ref<SVGGElement>;
}) {
  return (
    <svg viewBox="0 0 44 46" className={className} role="img" aria-label={title} shapeRendering="crispEdges" overflow="visible">
      {/* tail — the comb that rakes the bath; pivots at its root (31, 37) */}
      <g ref={tailRef}>
        <g fill="var(--rinse)">
          <rect x="30" y="34" width="6" height="4" />
          <rect x="34" y="30" width="4" height="6" />
          <rect x="36" y="25" width="4" height="7" />
          <rect x="37" y="20" width="4" height="6" />
        </g>
        <rect x="37" y="17" width="4" height="4" fill="var(--paper)" />
      </g>
      {/* ears */}
      <g fill="var(--rinse)">
        <rect x="8" y="5" width="6" height="5" />
        <rect x="9" y="2" width="4" height="3" />
        <rect x="26" y="5" width="6" height="5" />
        <rect x="27" y="2" width="4" height="3" />
      </g>
      <rect x="10" y="5" width="2" height="3" fill="var(--coral)" opacity=".85" />
      <rect x="28" y="5" width="2" height="3" fill="var(--coral)" opacity=".85" />
      {/* head */}
      <rect x="6" y="9" width="28" height="15" fill="var(--rinse)" />
      <rect x="6" y="9" width="3" height="15" fill="#353141" />
      <rect x="18" y="9" width="4" height="6" fill="var(--paper)" />
      <rect x="13" y="16" width="14" height="8" fill="var(--paper)" />
      {/* eyes */}
      <rect x="11" y="13" width="5" height="4" fill="var(--saffron)" />
      <rect x="24" y="13" width="5" height="4" fill="var(--saffron)" />
      <rect x="13" y="13" width="1" height="4" fill="var(--rinse)" />
      <rect x="26" y="13" width="1" height="4" fill="var(--rinse)" />
      {/* nose & mouth */}
      <rect x="19" y="17" width="2" height="2" fill="var(--coral)" />
      <rect x="18" y="20" width="1" height="1" fill="var(--rinse)" />
      <rect x="21" y="20" width="1" height="1" fill="var(--rinse)" />
      {/* whiskers */}
      <g fill="var(--rinse)" opacity=".55">
        <rect x="2" y="18" width="10" height="1" />
        <rect x="28" y="18" width="10" height="1" />
      </g>
      {/* body */}
      <rect x="8" y="24" width="24" height="16" fill="var(--rinse)" />
      <rect x="8" y="24" width="3" height="16" fill="#353141" />
      <rect x="15" y="24" width="10" height="14" fill="var(--paper)" />
      {/* bow tie */}
      <rect x="15" y="24" width="4" height="4" fill="var(--coral)" />
      <rect x="21" y="24" width="4" height="4" fill="var(--coral)" />
      <rect x="19" y="25" width="2" height="2" fill="#b94a2c" />
      {/* paws */}
      <rect x="11" y="39" width="7" height="4" fill="var(--paper)" />
      <rect x="22" y="39" width="7" height="4" fill="var(--paper)" />
      <rect x="11" y="43" width="18" height="1" fill="var(--ink-pool)" opacity=".18" />
    </svg>
  );
}
