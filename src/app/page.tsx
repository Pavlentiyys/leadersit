import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RingBoard, RingChat, RingTeam, Wordmark } from "@/components/brand";
import { Cast } from "@/components/landing/cast";
import { EbruBathStatic } from "@/components/landing/ebru-static";
import { HeroSlider } from "@/components/landing/hero-slider";
import { JoinButton } from "@/components/landing/join-button";
import { ModuleSheets } from "@/components/landing/module-sheets";
import { ScenarioDemo } from "@/components/landing/scenario-demo";
import type { Role } from "@/server/auth";
import { getSession, homeFor } from "@/server/dal/session";

export default function Home() {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>

      <header className="mx-auto flex w-full max-w-[90rem] items-center justify-between px-5 pt-5 sm:px-8 lg:px-12">
        <Link href="/" aria-label="CatHead, на главную">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-1 sm:gap-3" aria-label="Основная навигация">
          <a href="#cast" className="hidden rounded-full px-3 py-2 text-[0.95rem] font-medium text-ink hover:bg-ink-pool/6 md:inline">
            Команда
          </a>
          <a href="#scene" className="hidden rounded-full px-3 py-2 text-[0.95rem] font-medium text-ink hover:bg-ink-pool/6 md:inline">
            Как это устроено
          </a>
          <a href="#series" className="hidden rounded-full px-3 py-2 text-[0.95rem] font-medium text-ink hover:bg-ink-pool/6 md:inline">
            Модули
          </a>
          <Link href="/login" className="btn-line h-11 px-5">
            Войти
          </Link>
        </nav>
      </header>

      <main>
        {/* First viewport: three slides about the course, the one action stays put. */}
        <HeroSlider
          actions={
            <>
              <JoinButton />
              <p className="text-[0.95rem] text-ink-soft">
                Уже есть аккаунт?{" "}
                <Link href="/login" className="font-semibold text-ink-pool underline">
                  Войти
                </Link>
              </p>
            </>
          }
        />

        <section id="cast" className="scroll-mt-6 pt-6 pb-20 sm:pb-28 lg:pt-10">
          <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12">
            <h2 className="mb-8 max-w-3xl font-display text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.02] font-extrabold tracking-[-0.02em] text-balance text-ink-pool">
              Знакомься: твоя команда
            </h2>
            <Cast />
          </div>
        </section>

        <section id="scene" className="scroll-mt-6 bg-paper-deep/60 py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12">
            <h2 className="max-w-3xl font-display text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.02] font-extrabold tracking-[-0.02em] text-balance text-ink-pool">
              Сцена, а не тест с вариантами
            </h2>
            <p className="mt-5 mb-10 max-w-2xl text-lg leading-relaxed text-ink">
              В каждом модуле сначала короткая теория, потом сцена с этой командой. Попробуй сам: это пример из модуля «Стили и ситуационное лидерство».
            </p>
            <ScenarioDemo />
          </div>
        </section>

        <section id="series" className="scroll-mt-6 py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12">
            <div className="mb-12 flex flex-col gap-5">
              <h2 className="max-w-3xl font-display text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.02] font-extrabold tracking-[-0.02em] text-balance text-ink-pool">
                Восемь недель, восемь модулей
              </h2>
              <p className="max-w-2xl text-lg leading-relaxed text-ink">
                В каждом модуле теория, сцена и квиз. Модули открываются по неделям, на зачёт три попытки, в ведомость идёт лучшая.
              </p>
            </div>
            <ModuleSheets />
          </div>
        </section>

        <section className="relative overflow-hidden py-20 sm:py-28">
          <EbruBathStatic />
          <div className="relative mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12">
            <div className="max-w-[44rem] rounded-[var(--radius-sheet)] bg-paper p-7 shadow-sheet sm:p-10">
              <h2 className="font-display text-[clamp(2rem,4vw,3.2rem)] leading-[1.02] font-extrabold tracking-[-0.02em] text-balance text-ink-pool">
                Потом своя команда, уже из людей
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-ink">
                С девятой недели вы собираетесь в команды по 3-5 человек и ведёте учебный проект. Средний рейтинг команды должен быть не ниже порога, который задаёт преподаватель.
              </p>
              <ul className="mt-7 grid gap-4 sm:grid-cols-3">
                {[
                  { Icon: RingTeam, title: "Команда", text: "Лидер, роли и заявки на вступление" },
                  { Icon: RingBoard, title: "Доска задач", text: "От бэклога до «Готово», с историей" },
                  { Icon: RingChat, title: "Чат команды", text: "Его видит и преподаватель" },
                ].map(({ Icon, title, text }) => (
                  <li key={title} className="flex flex-col gap-1.5">
                    <Icon size={30} className="text-coral" />
                    <span className="font-display text-xl font-bold text-ink">{title}</span>
                    <span className="text-[0.95rem] leading-snug text-ink-soft">{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="py-20 sm:py-28">
          <div className="mx-auto flex w-full max-w-[90rem] flex-col items-start gap-8 px-5 sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:px-12">
            <h2 className="max-w-2xl font-display text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.02] font-extrabold tracking-[-0.02em] text-balance text-ink-pool">
              Команда уже ждёт своего тимлида
            </h2>
            <JoinButton />
          </div>
        </section>
      </main>

      <footer className="border-t border-ink-pool/12">
        <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-3 px-5 py-8 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
          <span>CatHead · курс «Лидерство в IT»</span>
          <Link href="/privacy" className="underline">
            Обработка персональных данных
          </Link>
        </div>
      </footer>
    </>
  );
}

async function RedirectIfSignedIn() {
  const session = await getSession();
  if (session) redirect(homeFor(session.user.role as Role));
  return null;
}
