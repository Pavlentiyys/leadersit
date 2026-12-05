"use client";
import { SpeakerHigh, SpeakerSlash } from "@phosphor-icons/react";
import { useSyncExternalStore } from "react";
import { setSoundOn, soundPref, soundPrefServerSnapshot } from "@/lib/sound";

const noopSubscribe = () => () => {};

/** HUD mute toggle. Default on; persisted in localStorage; nothing plays before the first gesture. */
export function SoundToggle() {
  const on = useSyncExternalStore(soundPref.subscribe, soundPref.get, soundPrefServerSnapshot);
  // false in the server HTML and during hydration: lets tests wait until the toggle really works
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Звук включён" : "Звук выключен"}
      title={on ? "Выключить звук" : "Включить звук"}
      onClick={() => setSoundOn(!on)}
      data-testid="sound-toggle"
      data-ready={ready ? "" : undefined}
      className="press grid size-10 shrink-0 place-items-center rounded-full text-ink-pool transition-colors hover:bg-ink-pool/8"
    >
      {on ? <SpeakerHigh size={22} weight="bold" aria-hidden="true" /> : <SpeakerSlash size={22} weight="bold" aria-hidden="true" className="text-ink-soft" />}
    </button>
  );
}
