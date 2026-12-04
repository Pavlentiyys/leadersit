import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TeamChat } from "@/components/team/team-chat";
import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { listBoard, STATUS_LABEL, TASK_STATUSES } from "@/server/services/board";
import { assertTeamAccess, TeamError, teamMembersView } from "@/server/services/teams";

export default function TeacherTeamPage({ params }: PageProps<"/teacher/teams/[teamId]">) {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 lg:px-12">
      <Link href="/teacher" className="text-sm font-semibold text-ink-pool underline">
        ← Кабинет
      </Link>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <TeamView params={params} />
      </Suspense>
    </main>
  );
}

async function TeamView({ params }: { params: PageProps<"/teacher/teams/[teamId]">["params"] }) {
  const { teamId } = await params;
  const u = await requireUser(["teacher", "admin"]);
  const actor = { id: u.id, role: u.role as Role };
  const team = await assertTeamAccess(actor, teamId).catch((e) => {
    if (e instanceof TeamError) notFound();
    throw e;
  });
  const [members, board] = await Promise.all([teamMembersView(teamId, true), listBoard(actor, teamId)]);
  return (
    <div className="mt-6">
      <h1 className="font-display text-4xl font-bold text-ink-pool">{team.name}</h1>
      <p className="mt-2 text-ink">{members.map((m) => `${m.name} (${m.nickname}${m.isLeader ? ", лидер" : ""}, рейтинг ${m.rating})`).join(" · ")}</p>
      <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section>
          <h2 className="font-display text-2xl font-bold text-ink-pool">Доска</h2>
          <div className="mt-3 grid auto-cols-[minmax(12rem,1fr)] grid-flow-col gap-3 overflow-x-auto">
            {TASK_STATUSES.map((s) => (
              <div key={s} className="rounded-[var(--radius-sheet)] bg-paper-deep/70 p-3">
                <h3 className="font-display text-lg font-bold text-ink">{STATUS_LABEL[s]}</h3>
                <ul className="mt-2 flex flex-col gap-2">
                  {board
                    .filter((t) => t.status === s)
                    .map((t) => (
                      <li key={t.id} className="rounded-2xl bg-paper p-3 text-sm shadow-sheet">
                        <span className="text-ink-soft tnum">#{t.number}</span> <b className="text-ink">{t.title}</b>
                        <span className="block text-ink-soft">{t.assignee ?? "без ответственного"}</span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2 className="font-display text-2xl font-bold text-ink-pool">Чат команды</h2>
          <div className="mt-3">
            <TeamChat teamId={teamId} me={u.id} readOnly />
          </div>
        </section>
      </div>
    </div>
  );
}
