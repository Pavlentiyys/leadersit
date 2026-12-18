import {
  ChalkboardTeacher,
  ChatsCircle,
  DeviceMobile,
  Kanban,
  Lightning,
  Plus,
  Sparkle,
  Student,
  TreeStructure,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand";
import { Cast } from "@/components/landing/cast";
import { JoinButton } from "@/components/landing/join-button";
import { LandingMotion } from "@/components/landing/landing-motion";
import { ReleaseGraph } from "@/components/landing/release-graph";
import { ScenarioDemo } from "@/components/landing/scenario-demo";
import { CURRICULUM } from "@/content/curriculum";
import type { Role } from "@/server/auth";
import { getSession, homeFor } from "@/server/dal/session";

const NAV = [
  { href: "#problem", label: "Проблема" },
  { href: "#solution", label: "Решение" },
  { href: "#benefits", label: "Преимущества" },
  { href: "#cast", label: "Команда" },
  { href: "#faq", label: "Вопросы" },
];

const PROBLEMS: { Icon: Icon; title: string; text: string }[] = [
  {
    Icon: Lightning,
    title: "Вчера писал код, сегодня отвечаешь за людей",
    text: "Повышение приходит без инструкции. Никто не показывает, как провести первый 1:1 или честно сказать заказчику, что сроки горят.",
  },
  {
    Icon: Student,
    title: "Лекции учат терминам, а не решениям",
    text: "Определение Scrum можно выучить за вечер. Что делать, когда сеньор молчит третью планёрку подряд, в учебнике не написано.",
  },
  {
    Icon: WarningCircle,
    title: "Ошибки лидера бьют по живой команде",
    text: "Неудачное решение стоит доверия и сорванного релиза. Откатить его, как коммит, не получится.",
  },
];

const STEPS = [
  { title: "Теория", text: "Короткий конспект темы недели: стили лидерства, 1:1, Scrum, Kanban, ретро." },
  { title: "Сцена", text: "Ты тимлид. Решаешь, как поступить, и сразу видишь, как меняются мораль, доверие и сроки." },
  { title: "Квиз", text: "Проверка по теме. Три попытки, в ведомость идёт лучшая." },
];

const FAQ = [
  {
    q: "Кто может присоединиться?",
    a: "Студенты, которые проходят дисциплину «Лидерство в IT». Код группы выдаёт преподаватель, его вводят при регистрации.",
  },
  {
    q: "Сколько длится курс?",
    a: "15 недель. Первые восемь недель по модулю в неделю, модули открываются по расписанию. С девятой недели идёт командный проект.",
  },
  {
    q: "Нужен ли опыт руководства?",
    a: "Нет. Курс для тех, кто ещё не вёл команду: сцены начинаются с первого дня в роли тимлида.",
  },
  {
    q: "Как ставится оценка?",
    a: "На каждый квиз три попытки, в ведомость идёт лучшая. В командной части средний рейтинг команды должен быть не ниже порога, который задаёт преподаватель.",
  },
  {
    q: "Кто видит мои данные?",
    a: "Однокурсники видят ник, кота, навыки и достижения. Имя, фамилию и учебный рейтинг видит только преподаватель.",
  },
  {
    q: "Можно заниматься с телефона?",
    a: "Да. Модули, доска задач и чат команды работают в мобильном браузере, приложение ставить не нужно.",
  },
];

const display = "font-display font-extrabold tracking-[-0.02em] text-balance";

export default function Home() {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>

      <main>
        {/* Hero: the branch graph is the whole ground of the first screen, edge to edge. */}
        <section className="relative isolate flex min-h-[100dvh] flex-col overflow-hidden bg-ink-pool text-on-ink">
          <ReleaseGraph seed={11} />
          <header className="relative mx-auto flex w-full max-w-[90rem] items-center justify-between gap-4 px-5 pt-5 sm:px-8 lg:px-12">
            <Link href="/" aria-label="CatHead, на главную">
              <Wordmark tone="light" />
            </Link>
            <nav className="flex items-center gap-1" aria-label="Основная навигация">
              {NAV.map((n) => (
                <a key={n.href} href={n.href} className="hidden rounded-full px-3 py-2 text-[0.95rem] font-medium text-on-ink/85 hover:bg-on-ink/10 hover:text-on-ink lg:inline">
                  {n.label}
                </a>
              ))}
              <Link href="/login" className="btn-ghost-light ml-2">
                Войти
              </Link>
            </nav>
          </header>

          <div className="relative mx-auto flex w-full max-w-[90rem] flex-1 flex-col justify-center px-5 pt-14 pb-20 sm:px-8 lg:px-12 lg:pb-28">
            <h1 data-hero-item="0" className={`${display} max-w-[21ch] text-[clamp(2.5rem,5.6vw,5rem)] leading-[1.03]`}>
              Стань тимлидом раньше, чем дадут команду
            </h1>
            <p data-hero-item="1" className="mt-6 max-w-[34rem] text-lg leading-relaxed text-on-ink/85 sm:text-xl">
              Курс «Лидерство в IT»: восемь недель решений в рабочих сценах, потом проект с настоящей командой.
            </p>
            <div data-hero-item="2" className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <JoinButton />
              <p className="text-[0.95rem] text-on-ink/80">
                Уже есть аккаунт?{" "}
                <Link href="/login" className="font-semibold text-on-ink underline">
                  Войти
                </Link>
              </p>
            </div>
          </div>
        </section>

        {/* Problem */}
        <section id="problem" className="scroll-mt-4 py-20 sm:py-28">
          <div className="mx-auto grid w-full max-w-[90rem] gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20 lg:px-12">
            <div className="lg:sticky lg:top-16 lg:self-start">
              <h2 className={`${display} text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.04] text-ink-pool`}>Тимлидом становятся за один день</h2>
              <p className="mt-5 max-w-[34rem] text-lg leading-relaxed text-ink">
                А учиться вести людей приходится уже на ходу, на своей первой команде и её релизах.
              </p>
            </div>
            <ul className="flex flex-col gap-10">
              {PROBLEMS.map(({ Icon, title, text }) => (
                <li key={title} data-problem-item className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2">
                  <span className="row-span-2 grid size-12 place-items-center rounded-full bg-coral/15 text-coral">
                    <Icon size={26} weight="duotone" aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-[1.6rem] leading-tight font-bold text-ink">{title}</h3>
                  <p className="max-w-[38rem] text-lg leading-relaxed text-ink-soft">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Solution */}
        <section id="solution" className="scroll-mt-4 bg-paper-deep/70 py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12">
            <h2 className={`${display} max-w-[22ch] text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.04] text-ink-pool`}>Курс, где лидерство пробуют руками</h2>
            <p className="mt-5 max-w-[40rem] text-lg leading-relaxed text-ink">
              Каждую неделю один модуль из трёх шагов. Ты ведёшь учебную команду, а цена ошибки здесь только баллы.
            </p>

            <ol data-steps className="relative mt-12 grid gap-8 sm:grid-cols-3 sm:gap-6">
              <span aria-hidden="true" data-steps-line className="absolute top-6 right-[16%] left-[16%] hidden h-0.5 origin-left bg-coral/60 sm:block" />
              {STEPS.map((s, i) => (
                <li key={s.title} data-step className="relative flex gap-4 sm:flex-col sm:items-center sm:text-center">
                  <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-ink-pool font-display text-xl font-bold text-on-ink tnum ring-8 ring-paper-deep">
                    {i + 1}
                  </span>
                  <span>
                    <span className="block font-display text-2xl font-bold text-ink">{s.title}</span>
                    <span className="mt-1.5 block max-w-[22rem] text-[1.05rem] leading-relaxed text-ink-soft">{s.text}</span>
                  </span>
                </li>
              ))}
            </ol>

            <div id="scene" className="mt-16 scroll-mt-4">
              <h3 className="mb-5 font-display text-2xl font-bold text-ink">Попробуй сцену из первого модуля</h3>
              <ScenarioDemo />
            </div>

            <div data-rail className="mt-20">
              <h3 className="font-display text-2xl font-bold text-ink">15 недель курса</h3>
              <div className="relative mt-6">
                <span aria-hidden="true" className="absolute top-0 right-0 left-0 h-1 rounded-full bg-ink-pool/10" />
                <span aria-hidden="true" data-rail-fill className="absolute top-0 right-0 left-0 h-1 origin-left rounded-full bg-coral" />
                <ol className="grid gap-x-6 gap-y-7 pt-7 sm:grid-cols-2 lg:grid-cols-4">
                  {CURRICULUM.map((m) => (
                    <li key={m.order} className="flex gap-3">
                      <span className="font-display text-3xl leading-none font-extrabold text-coral tnum">{m.order}</span>
                      <span>
                        <span className="block text-sm font-semibold text-ink-soft">Неделя {m.order}</span>
                        <span className="mt-0.5 block font-semibold leading-snug text-ink">{m.title}</span>
                      </span>
                    </li>
                  ))}
                  <li className="flex flex-col gap-2 rounded-[var(--radius-sheet)] bg-ink-pool p-6 text-on-ink sm:col-span-2 sm:flex-row sm:items-center sm:gap-6 lg:col-span-4">
                    <span className="font-display text-3xl leading-none font-extrabold text-saffron tnum">9-15</span>
                    <span>
                      <span className="block font-display text-2xl font-bold">Командный проект</span>
                      <span className="mt-1 block text-on-ink/85">
                        Команды по 3-5 человек: лидер и роли, канбан-доска, спринты с планированием и ретро, чат команды.
                      </span>
                    </span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section id="benefits" className="scroll-mt-4 py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12">
            <h2 className={`${display} max-w-[20ch] text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.04] text-ink-pool`}>Чем этот курс лучше лекций</h2>
            <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-6 lg:gap-5">
              <article className="relative isolate flex min-h-[22rem] flex-col justify-end overflow-hidden rounded-[var(--radius-sheet)] bg-ink-pool p-7 text-on-ink sm:p-9 md:col-span-2 lg:col-span-4 lg:row-span-2">
                <ReleaseGraph seed={23} density="quiet" />
                <TreeStructure size={34} weight="duotone" className="relative text-saffron" aria-hidden="true" />
                <h3 className="relative mt-4 max-w-[18ch] font-display text-[clamp(1.8rem,3vw,2.6rem)] leading-[1.05] font-extrabold">Решения нельзя переиграть</h3>
                <p className="relative mt-3 max-w-[32rem] text-lg leading-relaxed text-on-ink/85">
                  Как в жизни: выбор в сцене остаётся, а мораль, доверие и сроки команды меняются сразу. Так учатся думать на шаг вперёд.
                </p>
              </article>
              <Benefit Icon={Sparkle} tint="bg-coral/15" iconTint="text-coral" title="Прогресс виден каждый день" text="Опыт и уровни за модули, монеты, ачивки и рейтинг группы." className="lg:col-span-2" />
              <Benefit Icon={Kanban} tint="bg-saffron/25" iconTint="text-ink-pool" title="Проект на настоящей доске" text="Задачи от бэклога до «Готово», спринты с планированием и ретро." className="lg:col-span-2" />
              <Benefit Icon={ChalkboardTeacher} tint="bg-paper shadow-sheet" iconTint="text-tide" title="Преподаватель рядом" text="Видит прогресс группы, помогает командам, читает их чат и ведёт ведомость." className="lg:col-span-3" />
              <Benefit Icon={DeviceMobile} tint="bg-glacial/45" iconTint="text-ink-pool" title="Удобно с телефона" text="Сцену можно пройти в дороге, а задачу на доске сдвинуть между парами." className="lg:col-span-3" />
            </div>
          </div>
        </section>

        {/* Team: the only place the cats appear */}
        <section id="cast" className="scroll-mt-4 bg-paper-deep/70 py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12">
            <h2 className={`${display} text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.04] text-ink-pool`}>Знакомься: твоя команда</h2>
            <p className="mt-5 mb-10 max-w-[40rem] text-lg leading-relaxed text-ink">
              В сценах ты ведёшь команду «Мурпроект». Выбери позицию, чтобы узнать, кто есть кто.
            </p>
            <Cast />
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-4 py-20 sm:py-28">
          <div className="mx-auto grid w-full max-w-[90rem] gap-10 px-5 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20 lg:px-12">
            <h2 className={`${display} text-[clamp(2.2rem,4.4vw,3.6rem)] leading-[1.04] text-ink-pool lg:sticky lg:top-16 lg:self-start`}>Частые вопросы</h2>
            <div className="faq flex flex-col gap-3">
              {FAQ.map(({ q, a }) => (
                <details key={q} className="group rounded-[var(--radius-sheet)] bg-paper shadow-sheet">
                  <summary className="flex min-h-16 cursor-pointer items-center justify-between gap-4 px-6 py-4 font-display text-xl font-bold text-ink">
                    {q}
                    <span data-plus className="grid size-9 shrink-0 place-items-center rounded-full border-[1.5px] border-ink-pool/30 text-ink-pool group-hover:border-ink-pool">
                      <Plus size={18} weight="bold" aria-hidden="true" />
                    </span>
                  </summary>
                  <p className="max-w-[44rem] px-6 pb-6 text-lg leading-relaxed text-ink-soft">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA: the graph again, now as the release your team will ship */}
        <section className="relative isolate overflow-hidden bg-ink-pool py-24 text-on-ink sm:py-32">
          <ReleaseGraph seed={5} />
          <div className="relative mx-auto flex w-full max-w-[90rem] flex-col items-start gap-8 px-5 sm:px-8 lg:px-12">
            <h2 className={`${display} max-w-[16ch] text-[clamp(2.4rem,5vw,4.4rem)] leading-[1.03]`}>Команда уже ждёт своего тимлида</h2>
            <p className="max-w-[32rem] text-lg leading-relaxed text-on-ink/85">Код группы у преподавателя. Регистрация займёт пару минут.</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <JoinButton />
              <Link href="/login" className="btn-ghost-light h-[3.25rem]">
                Войти
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-paper">
        <div className="mx-auto grid w-full max-w-[90rem] gap-10 px-5 py-14 sm:px-8 md:grid-cols-[minmax(0,1fr)_auto] lg:px-12">
          <div className="flex flex-col gap-4">
            <Wordmark />
            <p className="max-w-[26rem] text-ink-soft">Учебная платформа курса «Лидерство в IT»: модули, сцены, квизы и командный проект.</p>
          </div>
          <nav aria-label="Разделы страницы" className="grid grid-cols-2 gap-x-10 gap-y-3 text-[0.95rem] sm:grid-cols-3">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="font-medium text-ink hover:text-ink-pool hover:underline">
                {n.label}
              </a>
            ))}
            <Link href="/login" className="font-medium text-ink hover:text-ink-pool hover:underline">
              Войти
            </Link>
          </nav>
          <div className="flex flex-col gap-3 border-t border-ink-pool/12 pt-6 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between md:col-span-2">
            <span className="inline-flex items-center gap-2">
              <ChatsCircle size={18} aria-hidden="true" /> Вопросы по курсу задавай своему преподавателю
            </span>
            <Link href="/privacy" className="underline">
              Обработка персональных данных
            </Link>
          </div>
        </div>
      </footer>

      <LandingMotion />
    </>
  );
}

function Benefit({ Icon, tint, iconTint, title, text, className = "" }: { Icon: Icon; tint: string; iconTint: string; title: string; text: string; className?: string }) {
  return (
    <article className={`flex flex-col rounded-[var(--radius-sheet)] p-7 sm:p-8 ${tint} ${className}`}>
      <Icon size={32} weight="duotone" className={iconTint} aria-hidden="true" />
      <h3 className="mt-4 font-display text-2xl leading-tight font-bold text-ink">{title}</h3>
      <p className="mt-2 text-[1.05rem] leading-relaxed text-ink-soft">{text}</p>
    </article>
  );
}

async function RedirectIfSignedIn() {
  const session = await getSession();
  if (session) redirect(homeFor(session.user.role as Role));
  return null;
}
