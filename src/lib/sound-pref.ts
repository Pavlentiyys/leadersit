/**
 * The student's «звук вкл/выкл» choice — the pure part (no WebAudio, no window), unit-tested.
 * Default is ON; only an explicit "off" mutes. Storage can be missing or throw (private mode,
 * blocked cookies) — then the choice just lives for this tab.
 */

export const SOUND_PREF_KEY = "kotlid.sound";

type ReadStore = Pick<Storage, "getItem">;
type WriteStore = Pick<Storage, "setItem">;

export function parseSoundPref(raw: string | null | undefined): boolean {
  return raw !== "off";
}

export function serializeSoundPref(on: boolean): "on" | "off" {
  return on ? "on" : "off";
}

export function readSoundPref(store: ReadStore | null | undefined): boolean {
  try {
    return parseSoundPref(store?.getItem(SOUND_PREF_KEY));
  } catch {
    return true;
  }
}

/** Returns false when the choice could not be persisted (it still applies to this tab). */
export function writeSoundPref(store: WriteStore | null | undefined, on: boolean): boolean {
  try {
    if (!store) return false;
    store.setItem(SOUND_PREF_KEY, serializeSoundPref(on));
    return true;
  } catch {
    return false;
  }
}

/** A tiny external store for useSyncExternalStore: one source of truth for HUD toggle and player. */
export function createSoundPrefStore(store: (ReadStore & WriteStore) | null | undefined) {
  let on: boolean | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    get(): boolean {
      if (on === null) on = readSoundPref(store);
      return on;
    },
    set(next: boolean) {
      on = next;
      writeSoundPref(store, next);
      emit();
    },
    /** another tab changed the key (the `storage` event) */
    sync(key: string | null, value: string | null) {
      if (key !== null && key !== SOUND_PREF_KEY) return;
      const next = key === null ? true : parseSoundPref(value); // key null = storage cleared
      if (next === on) return;
      on = next;
      emit();
    },
    subscribe(cb: () => void) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
  };
}
