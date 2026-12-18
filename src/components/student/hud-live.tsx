"use client";
import { useEffect, useState } from "react";

/**
 * The header's level and coins are rendered on the server, and refreshing the attempt page
 * would replace its result screen. So a finished attempt announces the new numbers instead.
 */
const EVENT = "cathead:hud";
type HudUpdate = { level: number; coinsDelta: number };

export function announceHud(update: HudUpdate) {
  window.dispatchEvent(new CustomEvent<HudUpdate>(EVENT, { detail: update }));
}

export function HudNumber({ kind, initial }: { kind: "level" | "coins"; initial: number }) {
  const [value, setValue] = useState(initial);
  const [seen, setSeen] = useState(initial);
  // a fresh server value (navigation) wins over what the client counted
  if (seen !== initial) {
    setSeen(initial);
    setValue(initial);
  }
  useEffect(() => {
    const on = (e: Event) => {
      const { level, coinsDelta } = (e as CustomEvent<HudUpdate>).detail;
      setValue((v) => (kind === "level" ? level : v + coinsDelta));
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [kind]);
  return <>{value}</>;
}
