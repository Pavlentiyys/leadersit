"use client";
import { EbruBath } from "@/components/ebru/ebru-bath";
import { SHEET_PALETTES } from "@/components/ebru/pigments";

const ORDER = ["tide", "dusk", "saffron", "glacier"] as const;
const STYLE = ["rings", "combed", "stone"] as const;

export function SheetThumb({ seed, order, dim }: { seed: number; order: number; dim?: boolean }) {
  return (
    <EbruBath
      seed={seed}
      palette={SHEET_PALETTES[ORDER[(order - 1) % ORDER.length]]}
      style={STYLE[(order - 1) % STYLE.length]}
      className={`absolute inset-0 size-full ${dim ? "opacity-55" : ""}`}
      label={`Лист модуля ${order}`}
    />
  );
}
