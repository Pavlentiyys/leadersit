/**
 * Kotlid's sound layer: every sound is synthesised with WebAudio at play time (no files,
 * nothing to license, ~0 bytes). Quiet by design (master gain 0.25) and short.
 *
 * Autoplay policy: the AudioContext is created only inside the first user gesture
 * (pointerdown / keydown / touchend, captured on window, so it exists before the click
 * handler that wants to play). Until then `play()` is a silent no-op — nothing ever sounds
 * on page load. Missing WebAudio, a closed context or any synthesis error never throws.
 *
 * Reduced motion does not mute: sound is controlled only by the HUD toggle.
 */
import { createSoundPrefStore } from "@/lib/sound-pref";

export type SoundName =
  | "click" // generic UI press (navigation-ish buttons, «Дальше», submit)
  | "choice" // picking an option in a quiz/widget
  | "drop" // ink drop: a scenario decision lands in the bath
  | "meterUp"
  | "meterDown"
  | "coin"
  | "levelUp"
  | "fanfare" // achievement unlocked
  | "correct" // a right answer in theory
  | "error"
  | "send"; // team chat message sent (subtle)

const MASTER_GAIN = 0.25;

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export const soundPref = createSoundPrefStore(safeStorage());
export const soundPrefServerSnapshot = () => true;

type Ctx = { ctx: AudioContext; out: AudioNode };
// Kept on globalThis, not in module scope: a dev hot reload re-evaluates this module, and a
// fresh `null` would silence everything until the next gesture (one AudioContext per page).
type SoundGlobal = { __kotlidAudio?: Ctx | null; __kotlidSoundArmed?: boolean };
const G = globalThis as typeof globalThis & SoundGlobal;

function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/** Runs inside a user gesture: create (once) or resume the context. */
function unlock() {
  try {
    let audio = G.__kotlidAudio ?? null;
    if (!audio) {
      const Ctor = audioContextCtor();
      if (!Ctor) return;
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      // a gentle limiter so chords never clip on cheap speakers
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.ratio.value = 6;
      master.connect(limiter).connect(ctx.destination);
      audio = G.__kotlidAudio = { ctx, out: master };
    }
    if (audio.ctx.state !== "running" && audio.ctx.state !== "closed") void audio.ctx.resume().catch(() => {});
  } catch {
    G.__kotlidAudio = null; // WebAudio refused (policy, OOM): stay silent
  }
}

function arm() {
  if (G.__kotlidSoundArmed || typeof window === "undefined") return;
  G.__kotlidSoundArmed = true;
  const opts = { capture: true, passive: true } as const;
  // stays attached (cheap): iOS can suspend/"interrupt" the context, the next gesture revives it
  for (const ev of ["pointerdown", "keydown", "touchend"] as const) window.addEventListener(ev, unlock, opts);
}
arm();
if (typeof window !== "undefined") {
  // per module instance: after a hot reload the new store must hear other tabs too
  window.addEventListener("storage", (e) => {
    if (e.storageArea === null || e.storageArea === safeStorage()) soundPref.sync(e.key, e.newValue);
  });
}

type ToneOpts = {
  freq: number;
  to?: number;
  glide?: number;
  type?: OscillatorType;
  dur: number;
  gain: number;
  attack?: number;
  lowpass?: number;
};

function tone({ ctx, out }: Ctx, t: number, o: ToneOpts) {
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? o.dur));
  const g = ctx.createGain();
  const attack = o.attack ?? 0.006;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  let node: AudioNode = osc.connect(g);
  if (o.lowpass) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = o.lowpass;
    node = node.connect(f);
  }
  node.connect(out);
  osc.start(t);
  osc.stop(t + o.dur + 0.03);
}

/** A soft bell: fundamental + a quiet octave partial. */
function bell(a: Ctx, t: number, freq: number, dur: number, gain: number) {
  tone(a, t, { freq, dur, gain, attack: 0.004 });
  tone(a, t, { freq: freq * 2, dur: dur * 0.6, gain: gain * 0.28, attack: 0.004 });
}

const N = { Eb4: 311.13, G4: 392, C5: 523.25, E5: 659.25, G5: 783.99, B5: 987.77, C6: 1046.5, E6: 1318.51 };

const VOICES: Record<SoundName, (a: Ctx, t: number) => void> = {
  click: (a, t) => tone(a, t, { freq: 1500, to: 900, type: "triangle", dur: 0.045, gain: 0.3 }),
  choice: (a, t) => tone(a, t, { freq: 660, to: 880, dur: 0.07, gain: 0.35, glide: 0.04 }),
  drop: (a, t) => {
    // a drop of pigment: a falling "bloop" and a faint echo ring
    tone(a, t, { freq: 1150, to: 260, glide: 0.11, dur: 0.22, gain: 0.55 });
    tone(a, t + 0.075, { freq: 720, to: 340, glide: 0.09, dur: 0.16, gain: 0.16 });
  },
  meterUp: (a, t) => {
    tone(a, t, { freq: N.C5, type: "triangle", dur: 0.13, gain: 0.4 });
    tone(a, t + 0.09, { freq: N.G5, type: "triangle", dur: 0.2, gain: 0.4 });
  },
  meterDown: (a, t) => {
    tone(a, t, { freq: N.G4, type: "triangle", dur: 0.15, gain: 0.38, lowpass: 1800 });
    tone(a, t + 0.11, { freq: N.Eb4, type: "triangle", dur: 0.24, gain: 0.38, lowpass: 1400 });
  },
  coin: (a, t) => {
    tone(a, t, { freq: N.B5, type: "triangle", dur: 0.07, gain: 0.35 });
    tone(a, t + 0.065, { freq: N.E6, type: "triangle", dur: 0.26, gain: 0.35 });
  },
  levelUp: (a, t) => {
    [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => bell(a, t + i * 0.09, f, 0.42, 0.36));
  },
  fanfare: (a, t) => {
    [N.G4, N.C5, N.E5].forEach((f, i) => tone(a, t + i * 0.1, { freq: f, type: "triangle", dur: 0.16, gain: 0.34 }));
    [N.C5, N.E5, N.G5, N.C6].forEach((f) => bell(a, t + 0.32, f, 0.8, 0.2));
  },
  correct: (a, t) => {
    bell(a, t, N.E5, 0.18, 0.34);
    bell(a, t + 0.085, N.B5, 0.26, 0.3);
  },
  error: (a, t) => {
    tone(a, t, { freq: 196, to: 165, type: "sawtooth", dur: 0.16, gain: 0.26, lowpass: 900 });
    tone(a, t + 0.15, { freq: 165, to: 147, type: "sawtooth", dur: 0.18, gain: 0.22, lowpass: 800 });
  },
  send: (a, t) => tone(a, t, { freq: 520, to: 880, glide: 0.06, dur: 0.1, gain: 0.22 }),
};

/**
 * Plays a sound if the student hasn't muted and has interacted with the page at least once.
 * `delay` in seconds is scheduled on the audio clock (independent of animation/reduced motion).
 */
export function play(name: SoundName, delay = 0): void {
  try {
    const audio = G.__kotlidAudio;
    if (!soundPref.get() || !audio || audio.ctx.state === "closed") return;
    VOICES[name](audio, audio.ctx.currentTime + 0.005 + Math.max(0, delay));
    // e2e hook: tests opt in by defining the array (addInitScript); never set in production
    const log = (window as Window & { __kotlidSounds?: string[] }).__kotlidSounds;
    if (Array.isArray(log)) log.push(name);
  } catch {
    /* never let a sound break the lesson */
  }
}

/** For the toggle: unmuting is itself a gesture, so confirm it audibly. */
export function setSoundOn(on: boolean) {
  soundPref.set(on);
  if (on) {
    unlock();
    play("click");
  }
}
