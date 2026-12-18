"use client";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useEffect, useState, type ReactNode } from "react";
import { CatBadge } from "@/components/cat-badge";
import { EbruBath } from "@/components/ebru/ebru-bath";
import { METER_PIGMENTS, SHEET_PALETTES } from "@/components/ebru/pigments";
import { HeroBath } from "@/components/landing/hero-bath";
import type { BreedId } from "@/lib/voxel/cat";

const LINEUP: BreedId[] = ["mainecoon", "siamese", "british", "kotlid", "bengal", "sphynx", "fold", "persian"];

function TeamVisual() {
  return (
    <div className="relative flex size-full items-center justify-center overflow-hidden rounded-[28px] bg-bath shadow-sheet lg:rounded-l-[36px] lg:rounded-r-none">
      <EbruBath seed={4417} palette={SHEET_PALETTES.glacier} style="stone" className="absolute inset-0 size-full opacity-60" label="Узор эбру" />
      <div className="relative grid w-full max-w-[40rem] grid-cols-4 gap-3 p-6 sm:gap-4 sm:p-10">
        {LINEUP.map((b) => (
          <CatBadge key={b} spec={{ breed: b }} size={160} className={`h-auto w-full rounded-2xl shadow-sheet ring-4 ring-paper ${b === "kotlid" ? "-translate-y-3" : ""}`} />
        ))}
      </div>
    </div>
  );
}

function SceneVisual() {
  return (
    <div className="relative flex size-full items-center justify-center overflow-hidden rounded-[28px] bg-bath shadow-sheet lg:rounded-l-[36px] lg:rounded-r-none">
      <EbruBath seed={7731} palette={SHEET_PALETTES.dusk} style="combed" className="absolute inset-0 size-full" label="Узор эбру" />
      {/* a still from module 1: the scene card as the student sees it */}
      <div className="relative mx-5 flex w-full max-w-[26rem] flex-col gap-4 rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:p-6">
        <div className="flex items-center gap-3">
          <CatBadge spec={{ breed: "mainecoon" }} size={52} className="rounded-xl" />
          <p className="text-[0.95rem] leading-snug text-ink">
            <span className="font-semibold">Борис</span> третью планёрку подряд молчит, хотя задача горит. Что сделаешь?
          </p>
        </div>
        <ul className="flex flex-col gap-2 text-[0.95rem] font-medium text-ink">
          <li className="rounded-xl border border-ink-pool/15 px-3.5 py-2.5">Поговорю с ним один на один</li>
          <li className="rounded-xl border border-ink-pool/15 px-3.5 py-2.5">Раздам задачу сам, без обсуждения</li>
        </ul>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-ink-soft">
          {METER_PIGMENTS.map((m) => (
            <li key={m.id} className="flex items-center gap-1.5">
              <span className="size-3 rounded-full" style={{ background: m.color }} aria-hidden="true" />
              {m.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const SLIDES: { title: string; text: string; visual: ReactNode }[] = [
  {
    title: "Каждое решение оставляет след",
    text: "Ты тимлид команды котов. Решение здесь как капля краски на воде: его не отменить.",
    visual: <HeroBath />,
  },
  {
    title: "Восемь котов и один тимлид",
    text: "Сеньор молчит, джун горит, директор ждёт релиз к пятнице. Вести их будешь ты.",
    visual: <TeamVisual />,
  },
  {
    title: "Сцена вместо теста с вариантами",
    text: "Короткая теория, сцена, потом квиз. Мораль, доверие и сроки в сцене меняются от твоих решений.",
    visual: <SceneVisual />,
  },
];

const AUTOPLAY_MS = 7000;

/**
 * The first viewport as three slides: what the course is, who is in it, how a module plays.
 * It advances on its own until the visitor touches it, pauses while hovered or focused,
 * and never moves by itself under reduced motion.
 */
export function HeroSlider({ actions }: { actions: ReactNode }) {
  const [index, setIndex] = useState(0);
  const [touched, setTouched] = useState(false);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (touched || paused || still) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % SLIDES.length), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [index, touched, paused, still]);

  const go = (i: number) => {
    setTouched(true);
    setIndex((i + SLIDES.length) % SLIDES.length);
  };
  const s = SLIDES[index];

  return (
    <section
      aria-roledescription="карусель"
      aria-label="О курсе"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="mx-auto grid w-full max-w-[90rem] gap-6 px-5 pt-4 pb-14 sm:px-8 lg:min-h-[min(calc(100dvh-5.5rem),58rem)] lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-0 lg:pt-6 lg:pr-0 lg:pb-10 lg:pl-12"
    >
      <div className="flex flex-col justify-center lg:pr-14">
        <div key={index} className="hero-copy-in min-h-[10.5rem] sm:min-h-[8.5rem] lg:min-h-[15rem]" aria-live={touched ? "polite" : "off"}>
          <h1 className="marble-text font-display text-[clamp(2.6rem,4.4vw,4.5rem)] leading-[1.02] font-bold tracking-[-0.025em] text-balance">
            {s.title}
          </h1>
          <p className="mt-5 max-w-[34rem] text-lg leading-snug text-ink sm:text-xl">{s.text}</p>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">{actions}</div>

        <div className="mt-9 flex items-center gap-3">
          <button type="button" onClick={() => go(index - 1)} aria-label="Предыдущий слайд" className="grid size-11 place-items-center rounded-full text-ink-pool hover:bg-ink-pool/8 active:scale-[0.96]">
            <CaretLeft size={22} weight="bold" />
          </button>
          <div className="flex items-center gap-1" role="group" aria-label="Слайды">
            {SLIDES.map((sl, i) => (
              <button
                key={sl.title}
                type="button"
                onClick={() => go(i)}
                aria-label={`Слайд ${i + 1}: ${sl.title}`}
                aria-current={i === index}
                className="grid h-11 w-9 place-items-center"
              >
                <span className={`block h-2 rounded-full transition-[width,background-color] duration-300 ${i === index ? "w-7 bg-ink-pool" : "w-2 bg-ink-pool/25"}`} />
              </button>
            ))}
          </div>
          <button type="button" onClick={() => go(index + 1)} aria-label="Следующий слайд" className="grid size-11 place-items-center rounded-full text-ink-pool hover:bg-ink-pool/8 active:scale-[0.96]">
            <CaretRight size={22} weight="bold" />
          </button>
        </div>
      </div>

      {/* every visual stays mounted, so drops in the bath survive a trip around the slides */}
      <div className="relative order-first -mx-5 h-[34dvh] min-h-[15rem] sm:mx-0 sm:h-[42dvh] sm:min-h-[18rem] lg:order-none lg:h-auto" onPointerDown={() => setTouched(true)}>
        {SLIDES.map((sl, i) => (
          <div
            key={sl.title}
            aria-roledescription="слайд"
            aria-label={`${i + 1} из ${SLIDES.length}`}
            aria-hidden={i !== index}
            inert={i !== index}
            className={`absolute inset-0 transition-opacity duration-700 ${i === index ? "opacity-100" : "pointer-events-none opacity-0"}`}
          >
            {sl.visual}
          </div>
        ))}
      </div>
    </section>
  );
}
