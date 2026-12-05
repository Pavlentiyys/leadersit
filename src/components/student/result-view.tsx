"use client";
import { useGSAP } from "@gsap/react";
import { CheckCircle, Star, XCircle } from "@phosphor-icons/react";
import gsap from "gsap";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { RingArrow } from "@/components/brand";
import { AccessoryIcon, AchievementMedal, RarityChip } from "@/components/cosmetics";
import { play } from "@/lib/sound";
import type { SubmitResult } from "@/server/services/attempts";

gsap.registerPlugin(useGSAP);

export function ResultView({ slug, result: r }: { slug: string; result: SubmitResult }) {
  const scope = useRef<HTMLDivElement>(null);
  const levelUp = r.level.after > r.level.before;

  // Sounds follow the same beats as the celebration, scheduled on the audio clock, so they
  // also play (unless muted) when reduced motion keeps the screen still. Once per result.
  const sounded = useRef(false);
  useEffect(() => {
    if (sounded.current) return;
    sounded.current = true;
    if (r.reward.coins > 0 || r.reward.xp > 0) [0.35, 0.75].forEach((t) => play("coin", t)); // the count-up ticks
    if (levelUp) play("levelUp", 0.95);
    if (r.achievements.length) play("fanfare", levelUp ? 1.6 : 1.15);
  }, [r, levelUp]);

  // The server result is visible immediately; the celebration only counts up on top of it.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ ok: "(prefers-reduced-motion: no-preference)" }, () => {
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
        scope.current?.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
          const to = Number(el.dataset.count);
          const o = { v: 0 };
          tl.to(o, { v: to, duration: 0.9, snap: { v: 1 }, onUpdate: () => void (el.textContent = String(o.v)) }, 0);
        });
        if (scope.current?.querySelector(".reward")) tl.from(".reward", { y: 14, opacity: 0, duration: 0.5, stagger: 0.08 }, 0.3);
        if (levelUp) tl.from(".level-up", { scale: 0.6, opacity: 0, duration: 0.6, ease: "back.out(1.8)" }, 0.8);
        // new achievements: each medal drops in and its rings spread outwards, like pigment
        if (r.achievements.length) {
          tl.from(".ach-card", { y: 18, opacity: 0, duration: 0.5, stagger: 0.18 }, 1.1);
          tl.from(".ach-medal", { scale: 0.3, rotate: -40, transformOrigin: "50% 50%", duration: 0.7, ease: "back.out(2)", stagger: 0.18 }, 1.2);
        }
      });
      return () => mm.revert();
    },
    { scope },
  );

  return (
    <div ref={scope} className="mx-auto max-w-[52rem]">
      <div className="rounded-[var(--radius-sheet)] bg-paper p-6 shadow-sheet sm:p-8">
        <p className="font-semibold text-ink-soft">
          {r.kind === "practice" ? "Тренировка — в ведомость не идёт" : r.counted ? `Зачётная попытка ${r.attemptNo} из 3` : "Сдано после дедлайна — в ведомость не идёт"}
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-2">
          <p className="font-display text-7xl leading-none font-bold text-ink-pool tnum">
            <span data-count={r.total}>{r.total}</span>
            <span className="text-3xl text-ink-soft">/100</span>
          </p>
          {r.previousBest !== null && r.kind === "graded" ? (
            <p className="pb-2 text-ink-soft">
              Лучший был {r.previousBest}
              {r.total > r.previousBest ? " — новый рекорд!" : ""}
            </p>
          ) : null}
        </div>
        <dl className="mt-6 grid grid-cols-3 gap-2">
          {[
            ["Теория", r.parts.theory],
            ["Сцена", r.parts.scenario],
            ["Квиз", r.parts.quiz],
          ].map(([label, v]) => (
            <div key={label} className="rounded-2xl bg-paper-deep/70 px-3 py-3">
              <dt className="text-sm font-semibold text-ink-soft">{label}</dt>
              <dd className="font-display text-3xl font-bold text-ink tnum">
                <span data-count={v}>{v}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex items-center gap-3">
          <span className="flex text-saffron" aria-label={`${r.ending.stars} из 3 звёзд`}>
            {[1, 2, 3].map((i) => (
              <Star key={i} size={22} weight="fill" className={i <= r.ending.stars ? "" : "opacity-25"} />
            ))}
          </span>
          <span className="font-display text-lg font-bold text-ink">Финал сцены: «{r.ending.title}»</span>
        </div>
        <p className="mt-2 text-ink">
          Квиз: {r.quiz.correct} из {r.quiz.total}.
          {r.quiz.wrongTopics.length ? ` Стоит повторить: ${r.quiz.wrongTopics.join(", ")}.` : " Без ошибок!"}
        </p>
      </div>

      {r.reward.xp > 0 || r.reward.coins > 0 ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="reward rounded-[var(--radius-sheet)] bg-ink-pool px-5 py-4 text-on-ink shadow-sheet">
            <p className="text-sm opacity-80">Опыт</p>
            <p className="font-display text-3xl font-bold tnum">
              +<span data-count={r.reward.xp}>{r.reward.xp}</span> XP
            </p>
          </div>
          <div className="reward rounded-[var(--radius-sheet)] bg-saffron px-5 py-4 text-ink shadow-sheet">
            <p className="text-sm">Монеты</p>
            <p className="font-display text-3xl font-bold tnum">
              +<span data-count={r.reward.coins}>{r.reward.coins}</span>
            </p>
          </div>
        </div>
      ) : r.kind === "graded" && r.counted ? (
        <p className="reward mt-4 text-ink-soft">Опыт и монеты начисляются, когда улучшаешь свой лучший результат.</p>
      ) : null}
      {levelUp ? (
        <p className="level-up mt-4 rounded-[var(--radius-sheet)] border-[1.5px] border-coral/50 bg-coral/10 px-5 py-4 font-display text-2xl font-bold text-ink-pool">
          Новый уровень: {r.level.after}!
        </p>
      ) : null}

      {r.achievements.length ? (
        <section aria-labelledby="new-achievements" className="mt-6">
          <h2 id="new-achievements" className="font-display text-2xl font-bold text-ink-pool">
            {r.achievements.length === 1 ? "Новое достижение" : "Новые достижения"}
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {r.achievements.map((a) => (
              <li key={a.code} className="ach-card flex gap-4 rounded-[var(--radius-sheet)] bg-paper p-4 shadow-sheet">
                <AchievementMedal rarity={a.rarity} earned size={60} className="ach-medal shrink-0" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="font-display text-xl leading-tight font-bold text-ink">{a.title}</h3>
                    <RarityChip rarity={a.rarity} />
                  </div>
                  <p className="mt-1 text-sm text-ink">{a.description}</p>
                  {a.skin ? (
                    <p className="mt-2 flex items-center gap-2 text-sm text-ink">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-bath">
                        <AccessoryIcon code={a.skin.code} size={30} />
                      </span>
                      <span>
                        Награда: <span className="font-semibold">{a.skin.title}</span> —{" "}
                        <Link href="/wardrobe" className="font-semibold text-ink-pool underline">
                          уже в гардеробе
                        </Link>
                      </span>
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {r.review ? (
        <section className="mt-8">
          <h2 className="font-display text-2xl font-bold text-ink-pool">Разбор квиза</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {r.review.map((q) => (
              <li key={q.id} className="flex gap-3 rounded-2xl bg-paper px-4 py-3 shadow-sheet">
                {q.correct ? <CheckCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-ok" /> : <XCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-danger" />}
                <div>
                  <p className="font-semibold text-ink">{q.prompt}</p>
                  <p className="mt-1 text-ink-soft">{q.explanation}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="mt-6 text-sm text-ink-soft">Правильные ответы откроются, когда закончатся зачётные попытки.</p>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/map" className="btn-ink">
          На карту курса <RingArrow size={22} />
        </Link>
        <Link href={`/m/${slug}`} className="btn-line">
          К модулю
        </Link>
      </div>
    </div>
  );
}
