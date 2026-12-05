import { RARITY_LABEL, type Rarity } from "@/domain/cosmetics";
import type { AccessoryKey } from "@/lib/voxel/accessories";
import { accessorySprite } from "@/lib/voxel/sprite";

/** Flat pixel icon of an accessory (no WebGL), centred in a square. */
export function AccessoryIcon({ code, size = 56, className = "" }: { code: AccessoryKey; size?: number; className?: string }) {
  const s = accessorySprite(code);
  const side = Math.max(s.width, s.height) + 2;
  const ox = (side - s.width) / 2;
  const oy = (side - s.height) / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" aria-hidden="true" className={className} data-accessory={code}>
      {s.runs.map((r, i) => (
        <rect key={i} x={r.x + ox} y={r.y + oy} width={r.w} height={1} fill={r.color} />
      ))}
    </svg>
  );
}

const RARITY_RING: Record<Rarity, { outer: string; inner: string; core: string }> = {
  common: { outer: "var(--tide)", inner: "var(--glacial)", core: "var(--tide)" },
  rare: { outer: "var(--coral)", inner: "var(--saffron)", core: "var(--coral)" },
  epic: { outer: "var(--ink-pool)", inner: "var(--saffron)", core: "var(--coral)" },
};

/** An achievement medallion in the ring language; locked ones are an empty dashed trace. */
export function AchievementMedal({ rarity, earned, size = 56, className = "" }: { rarity: Rarity; earned: boolean; size?: number; className?: string }) {
  const c = RARITY_RING[rarity];
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={className}>
      {earned ? (
        <>
          <circle cx="24" cy="24" r="22" fill={c.outer} />
          <circle cx="24" cy="24" r="17" fill="var(--paper)" />
          <circle cx="24" cy="24" r="13.5" fill={c.inner} />
          <circle cx="24" cy="24" r="9" fill="var(--paper)" />
          <circle cx="24" cy="24" r="6" fill={c.core} />
          {rarity === "epic" ? <circle cx="24" cy="24" r="19.5" fill="none" stroke="var(--saffron)" strokeWidth="1.4" /> : null}
        </>
      ) : (
        <>
          <circle cx="24" cy="24" r="21" fill="var(--paper-deep)" stroke="var(--ink-pool)" strokeOpacity=".28" strokeWidth="2" strokeDasharray="4 4" />
          <circle cx="24" cy="24" r="11" fill="none" stroke="var(--ink-pool)" strokeOpacity=".22" strokeWidth="2" />
          <circle cx="24" cy="24" r="3.5" fill="var(--ink-pool)" fillOpacity=".22" />
        </>
      )}
    </svg>
  );
}

export function RarityChip({ rarity, className = "" }: { rarity: Rarity; className?: string }) {
  const tone = rarity === "epic" ? "bg-saffron/30 text-ink" : rarity === "rare" ? "bg-coral/14 text-ink" : "bg-ink-pool/7 text-ink-soft";
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone} ${className}`}>{RARITY_LABEL[rarity]}</span>;
}

/** The coin glyph used by the HUD. */
export function Coin({ className = "size-5" }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full border-2 border-ink-pool/70 bg-saffron ${className}`} aria-hidden="true">
      <span className="size-[35%] rounded-full bg-ink-pool/70" />
    </span>
  );
}
