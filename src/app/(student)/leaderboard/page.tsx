import type { Metadata } from "next";
import { Suspense } from "react";
import { Reveal } from "@/components/motion";
import { CourseGroups, GroupBoard } from "@/components/student/leaderboard-view";
import { requireUser } from "@/server/dal/session";
import { studentLeaderboard } from "@/server/services/leaderboard";

export const metadata: Metadata = { title: "Рейтинг" };

export default function LeaderboardPage() {
  return (
    <Reveal as="main" className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
      <h1 data-reveal className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Рейтинг</h1>
      <p data-reveal className="mt-3 max-w-2xl text-lg text-ink">
        Опыт (XP) приходит за модули: чем лучше результат, тем больше. При равном опыте выше тот, кто набрал его раньше. Здесь видны только ники, коты и уровни — имён и почт нет.
      </p>
      <Suspense fallback={<div className="mt-10 h-96 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Boards />
      </Suspense>
    </Reveal>
  );
}

async function Boards() {
  const user = await requireUser(["student"]);
  const board = await studentLeaderboard(user.id);
  if (!board.group) return <p className="mt-10 text-ink-soft">Ты пока не состоишь в группе — рейтинг появится, когда преподаватель тебя добавит.</p>;
  return (
    <Reveal className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12" stagger={0.12}>
      <section data-reveal aria-labelledby="lb-group">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="lb-group" className="font-display text-3xl font-bold text-ink-pool">
            Моя группа
          </h2>
          <p className="text-sm font-semibold text-ink-soft">{board.group.name}</p>
        </div>
        <GroupBoard top={board.top} pinned={board.pinned} total={board.total} />
      </section>
      <section data-reveal aria-labelledby="lb-groups">
        <h2 id="lb-groups" className="mb-4 font-display text-3xl font-bold text-ink-pool">
          Группы курса
        </h2>
        <CourseGroups groups={board.groups} />
        <p className="mt-3 text-sm text-ink-soft">Считаем средний опыт на одного студента группы, поэтому размер группы не даёт преимущества.</p>
      </section>
    </Reveal>
  );
}
