"use client";
import { EbruBath } from "@/components/ebru/ebru-bath";
import { SHEET_PALETTES } from "@/components/ebru/pigments";

export function AuthBath() {
  return (
    <EbruBath
      seed={777}
      palette={SHEET_PALETTES.tide}
      style="combed"
      className="absolute inset-0 size-full"
      label="Узор эбру"
    />
  );
}
