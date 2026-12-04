"use client";
import { useEffect } from "react";
import { Bath, composeSheet, type SheetStyle } from "@/lib/ebru/marble";
import { PIGMENT } from "./pigments";

function sheetURL(seed: number, palette: string[], style: SheetStyle, w: number, h: number, ground: string, vein: string) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const bath = new Bath(w, h);
  composeSheet(bath, seed, palette, style);
  bath.draw(ctx, ground, vein);
  return canvas.toDataURL("image/png");
}

/**
 * Generates the world's marbled fills once per page load and exposes them as CSS variables:
 *  --marble-ink   ink-dominant sheet for pigment pills (.btn-ink)
 *  --marble-text  dark sheet with thin tide/coral veins for display lettering (.marble-text)
 * Until they exist, CSS falls back to solid ink — never a gradient.
 */
export function MarbleTextures() {
  useEffect(() => {
    const root = document.documentElement;
    const ink = sheetURL(31, [PIGMENT.ink, "#22336f", PIGMENT.ink, "#2c2a6e", PIGMENT.ink, "#1a2458"], "combed", 480, 160, PIGMENT.ink, "rgba(223,106,66,0.35)");
    const text = sheetURL(57, [PIGMENT.ink, "#23336f", PIGMENT.ink, PIGMENT.rinse, "#2b3f86", PIGMENT.ink], "combed", 900, 520, PIGMENT.ink, "rgba(223,106,66,0.8)");
    if (ink) root.style.setProperty("--marble-ink", `url(${ink})`);
    if (text) root.style.setProperty("--marble-text", `url(${text})`);
    if (ink && text) root.classList.add("has-marble");
  }, []);
  return null;
}
