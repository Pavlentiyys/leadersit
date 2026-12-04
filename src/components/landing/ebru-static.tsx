"use client";
import { EbruBath } from "@/components/ebru/ebru-bath";
import { PIGMENT } from "@/components/ebru/pigments";

/** A drenched indigo marbled field that owns a whole band of the page. */
export function EbruBathStatic() {
  return (
    <EbruBath
      seed={9091}
      palette={[PIGMENT.ink, PIGMENT.tide, PIGMENT.ink, PIGMENT.glacial, PIGMENT.ink, PIGMENT.coral]}
      style="combed"
      ground={PIGMENT.ink}
      className="absolute inset-0 size-full"
      label="Индиго-узор эбру"
    />
  );
}
