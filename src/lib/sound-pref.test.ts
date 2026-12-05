import { describe, expect, it, vi } from "vitest";
import { SOUND_PREF_KEY, createSoundPrefStore, parseSoundPref, readSoundPref, serializeSoundPref, writeSoundPref } from "./sound-pref";

function memoryStorage(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const throwing = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

describe("sound preference", () => {
  it("defaults to on; only an explicit off mutes", () => {
    expect(parseSoundPref(null)).toBe(true);
    expect(parseSoundPref(undefined)).toBe(true);
    expect(parseSoundPref("on")).toBe(true);
    expect(parseSoundPref("garbage")).toBe(true);
    expect(parseSoundPref("off")).toBe(false);
  });

  it("round-trips through storage", () => {
    const s = memoryStorage();
    expect(readSoundPref(s)).toBe(true);
    expect(writeSoundPref(s, false)).toBe(true);
    expect(s.data.get(SOUND_PREF_KEY)).toBe("off");
    expect(readSoundPref(s)).toBe(false);
    writeSoundPref(s, true);
    expect(s.data.get(SOUND_PREF_KEY)).toBe(serializeSoundPref(true));
    expect(readSoundPref(s)).toBe(true);
  });

  it("survives missing or throwing storage", () => {
    expect(readSoundPref(null)).toBe(true);
    expect(readSoundPref(throwing)).toBe(true);
    expect(writeSoundPref(null, false)).toBe(false);
    expect(writeSoundPref(throwing, false)).toBe(false);
  });

  it("store: reads lazily, persists, notifies subscribers", () => {
    const s = memoryStorage({ [SOUND_PREF_KEY]: "off" });
    const store = createSoundPrefStore(s);
    const cb = vi.fn();
    const off = store.subscribe(cb);
    expect(store.get()).toBe(false);
    store.set(true);
    expect(store.get()).toBe(true);
    expect(s.data.get(SOUND_PREF_KEY)).toBe("on");
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    store.set(false);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("store: a failed write still applies to this tab", () => {
    const store = createSoundPrefStore(throwing);
    expect(store.get()).toBe(true);
    store.set(false);
    expect(store.get()).toBe(false);
  });

  it("store: follows other tabs, ignores unrelated keys and no-op changes", () => {
    const store = createSoundPrefStore(memoryStorage());
    const cb = vi.fn();
    store.subscribe(cb);
    expect(store.get()).toBe(true);
    store.sync("kotlid.map.view", "2d");
    store.sync(SOUND_PREF_KEY, "on");
    expect(cb).not.toHaveBeenCalled();
    store.sync(SOUND_PREF_KEY, "off");
    expect(store.get()).toBe(false);
    expect(cb).toHaveBeenCalledTimes(1);
    store.sync(null, null); // storage.clear() in another tab → back to the default
    expect(store.get()).toBe(true);
    expect(cb).toHaveBeenCalledTimes(2);
  });
});
