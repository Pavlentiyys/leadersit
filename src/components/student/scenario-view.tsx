"use client";
import { useGSAP } from "@gsap/react";
import { Handshake, Heart, Hourglass, Star } from "@phosphor-icons/react";
import gsap from "gsap";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { chooseAction } from "@/actions/attempt";
import { RingArrow } from "@/components/brand";
import { PIGMENT } from "@/components/ebru/pigments";
import type { Meters } from "@/content/schema";
import type { ScenarioStepDTO } from "@/domain/dto";
import { CAST_BREED } from "@/lib/voxel/cat";
import type { AttemptView } from "@/server/services/attempts";

gsap.registerPlugin(useGSAP);

const CatStage = dynamic(() => import("@/components/three/cat-stage").then((m) => m.CatStage), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-bath" />,
});

const CAST_NAME: Record<string, string> = {
  kotlid: "Котлид", boris: "Борис", sima: "Сима", tim: "Тим", ryzhik: "Рыжик", osya: "Ося", frosya: "Фрося", arkady: "Аркадий Палыч",
};
const CAST_ROLE: Record<string, string> = {
  kotlid: "это ты", boris: "сеньор, бэкенд", sima: "фронтенд", tim: "джун", ryzhik: "мидл", osya: "DevOps", frosya: "аналитик и дизайнер", arkady: "директор",
};

const METERS: { id: keyof Meters; label: string; color: string; Icon: ComponentType<{ size?: number; weight?: "fill" }> }[] = [
  { id: "morale", label: "Мораль", color: PIGMENT.coral, Icon: Heart },
  { id: "trust", label: "Доверие", color: PIGMENT.ink, Icon: Handshake },
  { id: "deadline", label: "Сроки", color: PIGMENT.saffron, Icon: Hourglass },
];

export function ScenarioView({ view, onFinished, onContinue }: { view: AttemptView; onFinished: () => void; onContinue: () => void }) {
  const [cur, setCur] = useState<ScenarioStepDTO & { finished: boolean }>(view.scenario);
  const [delta, setDelta] = useState<Partial<Meters>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mood, setMood] = useState<"talking" | "happy" | "sad">("talking");
  const scope = useRef<HTMLDivElement>(null);
  const node = cur.node;
  const speaker = node.type === "ending" ? "kotlid" : (node.speaker ?? "kotlid");

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ ok: "(prefers-reduced-motion: no-preference)" }, () => {
        gsap.from(".scene-text", { y: 12, autoAlpha: 0, duration: 0.45, ease: "power3.out" });
        gsap.from(".scene-choice", { y: 10, autoAlpha: 0, duration: 0.35, ease: "power3.out", stagger: 0.06, delay: 0.15 });
      });
      return () => mm.revert();
    },
    { scope, dependencies: [node.id], revertOnUpdate: true },
  );

  async function act(action: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await chooseAction(view.id, action);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const sum = r.data.delta.morale + r.data.delta.trust + r.data.delta.deadline;
    setMood(sum > 0 ? "happy" : sum < 0 ? "sad" : "talking");
    setDelta(r.data.delta);
    setCur(r.data);
    if (r.data.finished) onFinished();
  }

  // keyboard: 1–4 pick a choice, Enter continues narration
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (node.type === "choice") {
        const i = Number(e.key) - 1;
        if (i >= 0 && i < node.choices.length) void act(node.choices[i].id);
      } else if (node.type === "narration" && e.key === "Enter") void act("continue");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div ref={scope} className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-10">
      <div className="flex flex-col gap-4">
        <div className="relative h-[30dvh] min-h-48 overflow-hidden rounded-[28px] bg-bath shadow-sheet lg:aspect-square lg:h-auto">
          <CatStage spec={{ breed: CAST_BREED[speaker] ?? "kotlid" }} emotion={node.type === "ending" ? (node.rating === 3 ? "happy" : node.rating === 1 ? "sad" : "idle") : mood} label={`${CAST_NAME[speaker]} — ${CAST_ROLE[speaker]}`} className="size-full" />
          <p className="absolute top-4 left-4 rounded-full bg-paper/95 px-3 py-1.5 text-sm shadow-sheet">
            <b className="font-display text-base text-ink">{CAST_NAME[speaker]}</b> <span className="text-ink-soft">· {CAST_ROLE[speaker]}</span>
          </p>
        </div>
        <MeterStrip meters={cur.meters} delta={delta} />
      </div>

      <div className="flex flex-col">
        {node.type === "ending" ? (
          <div className="rounded-[var(--radius-sheet)] bg-paper p-6 shadow-sheet sm:p-8">
            <div className="flex gap-1 text-saffron" aria-label={`${node.rating} из 3 звёзд`}>
              {[1, 2, 3].map((i) => (
                <Star key={i} size={30} weight="fill" className={i <= node.rating ? "" : "opacity-25"} />
              ))}
            </div>
            <h2 className="scene-text mt-3 font-display text-3xl font-bold text-ink-pool">{node.title}</h2>
            <p className="scene-text mt-3 text-lg leading-relaxed text-ink">{node.text}</p>
            <button type="button" className="btn-ink mt-6" onClick={onContinue}>
              К квизу <RingArrow size={22} />
            </button>
          </div>
        ) : (
          <>
            <p className="scene-text font-display text-[1.6rem] leading-snug text-ink sm:text-[1.85rem]">{node.text}</p>
            {node.type === "choice" ? (
              <div className="mt-6 flex flex-col gap-2.5" role="group" aria-label="Что ты делаешь?">
                {node.choices.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={busy}
                    onClick={() => act(c.id)}
                    className="scene-choice group flex items-center gap-4 rounded-2xl border-[1.5px] border-ink-pool/25 bg-white/60 px-4 py-3.5 text-left text-[1.05rem] font-medium text-ink transition-colors hover:border-ink-pool/70 disabled:opacity-60"
                  >
                    <kbd className="grid size-8 shrink-0 place-items-center rounded-full border-[1.5px] border-ink-pool/40 font-sans text-sm font-bold tnum group-hover:border-ink-pool">{i + 1}</kbd>
                    {c.text}
                  </button>
                ))}
              </div>
            ) : (
              <button type="button" className="btn-ink scene-choice mt-6 self-start" disabled={busy} onClick={() => act("continue")}>
                Дальше <RingArrow size={22} />
              </button>
            )}
            <p className="mt-5 text-sm text-ink-soft">Выбор нельзя отменить — как и в жизни тимлида.</p>
          </>
        )}
        {error ? <p className="mt-4 text-danger" role="alert">{error}</p> : null}
      </div>
    </div>
  );
}

function MeterStrip({ meters, delta }: { meters: Meters; delta: Partial<Meters> }) {
  const ref = useRef<HTMLUListElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ ok: "(prefers-reduced-motion: no-preference)" }, () => {
        gsap.from(".meter-delta", { y: 8, autoAlpha: 0, duration: 0.4, ease: "back.out(2)" });
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [meters.morale, meters.trust, meters.deadline], revertOnUpdate: true },
  );
  return (
    <ul ref={ref} className="grid grid-cols-3 gap-2" aria-label="Состояние команды" aria-live="polite">
      {METERS.map(({ id, label, color, Icon }) => {
        const v = meters[id];
        const d = delta[id] ?? 0;
        const critical = v < 25;
        return (
          <li key={id} className={`rounded-2xl bg-paper px-3 py-3 shadow-sheet ${critical ? "ring-2 ring-danger/50" : ""}`}>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <span style={{ color }}>
                <Icon size={18} weight="fill" />
              </span>
              {label}
            </span>
            <span className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold text-ink tnum">{v}</span>
              {d !== 0 ? <span className={`meter-delta text-sm font-bold tnum ${d > 0 ? "text-ok" : "text-danger"}`}>{d > 0 ? `+${d}` : `−${Math.abs(d)}`}</span> : null}
            </span>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink-pool/10">
              <span className="block h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${v}%`, background: critical ? "var(--danger)" : color }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
