import { BADGE_GRID, catBadgeRuns, DEFAULT_CAT } from "@/lib/voxel/badge";
import { BREEDS, type CatSpec } from "@/lib/voxel/cat";

/**
 * The student's cat as a flat pixel badge (inline SVG, no WebGL) — for lists and leaderboards.
 * Falls back to Котлид in a tuxedo when no cat is saved. Decorative by default: pass `label`
 * when the badge is the only thing naming the cat.
 */
export function CatBadge({ spec, size = 40, label, className = "" }: { spec?: CatSpec | null; size?: number; label?: string; className?: string }) {
  const s = spec ?? DEFAULT_CAT;
  const runs = catBadgeRuns(s);
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };
  return (
    <svg
      viewBox={`-1 -1 ${BADGE_GRID + 2} ${BADGE_GRID + 2}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={`shrink-0 ${className}`}
      data-breed={s.breed}
      {...a11y}
    >
      {label ? <title>{label}</title> : null}
      <rect x="-1" y="-1" width={BADGE_GRID + 2} height={BADGE_GRID + 2} rx="4" fill="var(--bath)" />
      {runs.map((r) => (
        <rect key={`${r.outline ? "o" : "c"}${r.x},${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.color} fillOpacity={r.outline ? 0.22 : undefined} />
      ))}
    </svg>
  );
}

export function catBadgeLabel(spec?: CatSpec | null) {
  return `Кот: ${BREEDS[(spec ?? DEFAULT_CAT).breed].name}`;
}
