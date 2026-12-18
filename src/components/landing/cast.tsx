"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CatBadge } from "@/components/cat-badge";
import { getMapEnv, subscribeMapEnv } from "@/lib/map-env";
import type { BreedId } from "@/lib/voxel/cat";

// three.js downloads only when the stage nears the screen, and never on devices without 3D
const CastStage = dynamic(() => import("@/components/three/cast-stage"), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-bath" />,
});

// Who is who comes from the course cast (docs/design/track-curriculum.md and the module scenes).
// The chips name the position; the cat's own name lives in the line underneath.
const CAST: { breed: BreedId; role: string; name: string; line: string }[] = [
  { breed: "kotlid", role: "Тимлид", name: "Котлид", line: "Это ты, Котлид. Вчера разработчик, сегодня лид команды «Мурпроект». Решать, как её вести, будешь ты." },
  { breed: "mainecoon", role: "Сеньор, бэкенд", name: "Борис", line: "Борис, десять лет в бэкенде. Тоже хотел стать лидом и пока молчит." },
  { breed: "siamese", role: "Фронтенд", name: "Сима", line: "Сима, сильная во фронтенде, но после инцидента в проде боится трогать чекаут." },
  { breed: "british", role: "Джун", name: "Тим", line: "Тим, вторая неделя в команде. Горит желанием, но многое видит впервые." },
  { breed: "bengal", role: "Мидл", name: "Рыжик", line: "Рыжик хочет стать сеньором и бывает резок на код-ревью." },
  { breed: "sphynx", role: "DevOps", name: "Ося", line: "Ося, интроверт. Может месяцами дежурить один и никому не сказать." },
  { breed: "fold", role: "Аналитик и дизайнер", name: "Фрося", line: "Фрося первой спрашивает, будет ли ретро, и помнит, о чём договорились." },
  { breed: "persian", role: "Директор", name: "Аркадий Палыч", line: "Аркадий Палыч ждёт релиз к пятнице и любит отчёты." },
];
const BREEDS = CAST.map((c) => c.breed);

/** `near` latches once the element comes within a screen of the viewport; `onScreen` tracks it live. */
function useVisibility<T extends Element>() {
  const ref = useRef<T>(null);
  const [state, setState] = useState({ near: false, onScreen: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const near = new IntersectionObserver(([e]) => e.isIntersecting && setState((s) => (s.near ? s : { ...s, near: true })), {
      rootMargin: "100% 0px",
    });
    const on = new IntersectionObserver(([e]) => setState((s) => ({ near: s.near || e.isIntersecting, onScreen: e.isIntersecting })));
    near.observe(el);
    on.observe(el);
    return () => {
      near.disconnect();
      on.disconnect();
    };
  }, []);
  return [ref, state] as const;
}

export function Cast() {
  const env = useSyncExternalStore(subscribeMapEnv, getMapEnv, () => null);
  const [picked, setPicked] = useState(0);
  const [lost, setLost] = useState(false);
  const [stage, vis] = useVisibility<HTMLDivElement>();
  const onLost = useCallback(() => setLost(true), []);

  // the same rule the island map uses: no WebGL 2 or data saver means a flat lineup, no three.js
  const flat = env !== null && (env.choice.tier === 0 || lost);
  const c = CAST[picked];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div
        ref={stage}
        className="relative h-[clamp(15rem,34vw,22rem)] overflow-hidden rounded-[var(--radius-sheet)] bg-bath shadow-sheet"
        role="img"
        aria-label="Команда котов: тимлид, сеньор, фронтенд, джун, мидл, DevOps, аналитик и директор"
        data-testid="cast-stage"
      >
        {env === null ? null : flat ? (
          <div className="flex size-full items-center justify-center gap-[2%] px-4">
            {CAST.map((m, i) => (
              <CatBadge key={m.breed} spec={{ breed: m.breed }} size={96} className={`w-[11%] ${i === picked ? "-translate-y-2" : "opacity-80"}`} />
            ))}
          </div>
        ) : vis.near ? (
          <CastStage cast={BREEDS} picked={picked} onPick={setPicked} active={vis.onScreen} still={env.reducedMotion} onLost={onLost} />
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div
          role="group"
          aria-label="Познакомиться с котом"
          className="-mx-5 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pt-1 pb-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          {CAST.map((m, i) => (
            <button
              key={m.breed}
              type="button"
              aria-pressed={i === picked}
              onClick={() => setPicked(i)}
              className={`flex h-11 shrink-0 snap-start items-center gap-2 rounded-full pr-4 pl-1.5 text-[0.95rem] font-semibold transition-[background-color,color,transform] active:scale-[0.98] ${
                i === picked ? "bg-ink-pool text-on-ink" : "bg-paper text-ink shadow-sheet hover:bg-ink-pool/8"
              }`}
            >
              <span className="grid size-8 place-items-center rounded-full bg-bath">
                <CatBadge spec={{ breed: m.breed }} size={26} />
              </span>
              {m.role}
            </button>
          ))}
        </div>
        <div aria-live="polite" className="min-h-[6.5rem]">
          <p className="font-display text-[1.75rem] leading-tight font-bold text-ink-pool">
            {c.role}
          </p>
          <p className="mt-2 max-w-[40rem] text-lg leading-relaxed text-ink">{c.line}</p>
        </div>
      </div>
    </div>
  );
}
