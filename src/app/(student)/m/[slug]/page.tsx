import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { startAttemptAction } from "@/actions/attempt";
import { RingArrow } from "@/components/brand";
import { Reveal } from "@/components/motion";
import { SheetThumb } from "@/components/student/sheet-thumb";
import { MAX_GRADED_ATTEMPTS } from "@/domain/scoring";
import { requireUser } from "@/server/dal/session";
import { listModules } from "@/server/services/attempts";

export default function ModulePage({ params }: PageProps<"/m/[slug]">) {
  return (
    <main className="mx-auto w-full max-w-[72rem] px-5 py-10 sm:px-8">
      <Link href="/map" className="text-sm font-semibold text-ink-pool underline">
        ← Карта курса
      </Link>
      <Suspense fallback={<div className="mt-8 h-72 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <ModuleIntro params={params} />
      </Suspense>
    </main>
  );
}

async function ModuleIntro({ params }: { params: PageProps<"/m/[slug]">["params"] }) {
  const { slug } = await params;
  const user = await requireUser(["student"]);
  const m = (await listModules(user.id)).find((x) => x.slug === slug);
  if (!m) notFound();
  const left = Math.max(0, MAX_GRADED_ATTEMPTS - m.gradedUsed);
  const cta = m.inProgress ? "Продолжить попытку" : left > 0 ? `Начать зачётную попытку ${m.gradedUsed + 1} из ${MAX_GRADED_ATTEMPTS}` : "Пройти для тренировки";

  return (
    <Reveal className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-center" stagger={0.07}>
      <div>
        <p data-reveal className="font-display text-2xl font-extrabold text-coral tnum">Модуль {m.order}</p>
        <h1 data-reveal className="mt-1 font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-balance text-ink-pool">{m.title}</h1>
        <p data-reveal className="mt-4 max-w-xl text-lg leading-relaxed text-ink">{m.summary}</p>
        <ul data-reveal className="mt-6 grid max-w-xl gap-2 text-ink">
          <li><b>Теория</b> — читай и отвечай на мини-вопросы: засчитывается первый ответ.</li>
          <li><b>Сцена</b> — решения с командой котов. Отменить выбор нельзя.</li>
          <li><b>Квиз</b> — вопросы из пула, у каждой попытки свои.</li>
        </ul>
        {m.access.state !== "open" ? (
          <p data-reveal className="mt-8 rounded-2xl bg-paper-deep px-4 py-3 text-ink">Модуль пока закрыт.</p>
        ) : (
          <form data-reveal action={startAttemptAction.bind(null, slug)} className="mt-8 flex flex-wrap items-center gap-4">
            <button type="submit" className="btn-ink">
              {cta} <RingArrow size={22} />
            </button>
            {m.best !== null ? <span className="text-ink-soft">Лучший балл: <b className="text-ink tnum">{m.best}</b></span> : null}
          </form>
        )}
        {left === 0 && !m.inProgress ? <p className="mt-3 text-sm text-ink-soft">Зачётные попытки закончились — эта не повлияет на оценку, зато покажет разбор.</p> : null}
      </div>
      <div data-reveal className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-sheet)] shadow-sheet">
        <SheetThumb seed={1000 + m.order * 37} order={m.order} />
      </div>
    </Reveal>
  );
}
