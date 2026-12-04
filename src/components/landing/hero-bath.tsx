"use client";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useCallback, useRef, useState } from "react";
import { TuxedoCat } from "@/components/brand";
import { EbruBath } from "@/components/ebru/ebru-bath";
import { METER_PIGMENTS, SHEET_PALETTES } from "@/components/ebru/pigments";

gsap.registerPlugin(useGSAP);

/** The landing's live bath: pick a pigment, tap to drop it, drag to comb — Котлид's tail does the combing. */
export function HeroBath() {
  const [pigment, setPigment] = useState<string>(METER_PIGMENTS[0].color);
  const [drops, setDrops] = useState(0);
  const scope = useRef<HTMLDivElement>(null);
  const tail = useRef<SVGGElement>(null);

  // Context-safe handlers are created inside useGSAP (so they're reverted on unmount) and
  // reached through refs; the bath receives stable wrappers.
  const combFx = useRef<(dir: { x: number; y: number }) => void>(() => {});
  const dropFx = useRef<() => void>(() => {});

  useGSAP(
    (_ctx, contextSafe) => {
      const mm = gsap.matchMedia();
      let motionOk = true;
      mm.add({ reduce: "(prefers-reduced-motion: reduce)" }, (c) => {
        motionOk = !c.conditions?.reduce;
      });
      const origin = { svgOrigin: "31 37" };

      // While the visitor rakes the bath, the tail leans into the stroke, then settles back.
      combFx.current = contextSafe!((dir: { x: number; y: number }) => {
        if (!motionOk || !tail.current) return;
        const lean = gsap.utils.clamp(-32, 32, dir.x * 26 - dir.y * 14);
        gsap.to(tail.current, { ...origin, rotation: lean, duration: 0.22, ease: "power3.out", overwrite: "auto" });
        gsap.to(tail.current, { ...origin, rotation: 0, duration: 0.9, ease: "elastic.out(1, 0.45)", delay: 0.28 });
      });

      // A drop: one flick of the tail, the way you'd shake pigment off a brush.
      dropFx.current = contextSafe!(() => {
        if (!motionOk || !tail.current) return;
        gsap
          .timeline({ defaults: origin })
          .to(tail.current, { rotation: -22, duration: 0.14, ease: "power2.out" })
          .to(tail.current, { rotation: 0, duration: 0.8, ease: "elastic.out(1, 0.4)" });
      });
      return () => mm.revert();
    },
    { scope },
  );

  const onComb = useCallback((dir: { x: number; y: number }) => combFx.current(dir), []);
  const onDrop = useCallback(() => {
    setDrops((d) => d + 1);
    dropFx.current();
  }, []);

  return (
    <div ref={scope} className="relative h-full min-h-[20rem] overflow-hidden rounded-[28px] bg-bath shadow-sheet lg:rounded-l-[36px] lg:rounded-r-none">
      <EbruBath
        seed={20270201}
        palette={SHEET_PALETTES.tide}
        style="rings"
        interactive
        pigment={pigment}
        onUserDrop={onDrop}
        onComb={onComb}
        className="absolute inset-0 size-full"
        label="Ванна эбру: нажми, чтобы уронить каплю выбранного пигмента, проведи, чтобы расчесать узор"
      />
      <TuxedoCat
        tailRef={tail}
        className="pointer-events-none absolute bottom-16 left-3 w-24 drop-shadow-[0_8px_14px_rgba(27,43,102,0.35)] sm:bottom-4 sm:left-6 sm:w-40"
      />

      <div className="absolute inset-x-0 bottom-0 flex justify-end p-3 sm:p-5">
        <fieldset className="flex items-center gap-1 rounded-full bg-paper/95 p-1 shadow-sheet sm:gap-1.5 sm:p-1.5">
          <legend className="sr-only">Пигмент для капли</legend>
          {METER_PIGMENTS.map((m) => {
            const active = m.color === pigment;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPigment(m.color)}
                className={`flex h-10 items-center gap-1.5 rounded-full pr-3 pl-1.5 text-sm font-semibold transition-colors sm:gap-2 sm:pr-3.5 ${
                  active ? "bg-ink-pool text-on-ink" : "text-ink hover:bg-ink-pool/8"
                }`}
              >
                <span className="grid size-7 place-items-center rounded-full" style={{ background: m.color }}>
                  <span className="size-3 rounded-full border-2 border-paper/90" />
                </span>
                {m.label}
              </button>
            );
          })}
        </fieldset>
      </div>
      <p
        className="pointer-events-none absolute top-3 right-3 max-w-[14rem] rounded-2xl bg-paper/95 px-3 py-2 text-right text-sm leading-snug text-ink-soft sm:top-4 sm:right-5 sm:max-w-[15rem]"
        aria-live="polite"
      >
        {drops === 0
          ? "Нажми на воду — упадёт капля. Проведи — расчешешь узор."
          : drops < 4
            ? "Видишь? Новая капля сдвинула всё, что было до неё."
            : "Отменить нельзя. Как и решения тимлида."}
      </p>
    </div>
  );
}
