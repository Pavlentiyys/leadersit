import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { LockControl } from "@/components/teacher/lock-control";
import { TeacherShell } from "@/components/teacher/shell";
import { Kanban } from "@/components/team/kanban";
import { Sprints } from "@/components/team/sprints";
import { TeamChat } from "@/components/team/team-chat";
import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { listBoard } from "@/server/services/board";
import { listSprints, sprintsForClient } from "@/server/services/sprints";
import { assertTeamAccess, TeamError, teamMembersView } from "@/server/services/teams";

export const metadata: Metadata = { title: "Команда" };

export default function TeacherTeamPage({ params }: PageProps<"/teacher/teams/[teamId]">) {
  return (
    <TeacherShell>
      <TeamView params={params} />
    </TeacherShell>
  );
}

async function TeamView({ params }: { params: PageProps<"/teacher/teams/[teamId]">["params"] }) {
  const { teamId } = await params;
  const u = await requireUser(["teacher", "admin"]);
  const actor = { id: u.id, role: u.role as Role };
  if (!z.uuid().safeParse(teamId).success) notFound();
  const team = await assertTeamAccess(actor, teamId).catch((e) => {
    if (e instanceof TeamError) notFound();
    throw e;
  });
  const [members, board, sprintRows] = await Promise.all([teamMembersView(teamId, true), listBoard(actor, teamId), listSprints(actor, teamId)]);
  const sprints = sprintsForClient(sprintRows);
  const tasks = board.map((t) => ({ ...t, deadline: t.deadline?.toISOString() ?? null, lockedAt: t.lockedAt?.toISOString() ?? null }));
  const memberList = members.map((m) => ({ id: m.userId, nickname: m.nickname }));
  const openSprint = sprints.find((s) => s.status !== "closed") ?? null;
  return (
    <div className="mt-6">
      <h1 className="font-display text-4xl font-bold text-ink-pool">{team.name}</h1>
      <p className="mt-2 text-ink">{members.map((m) => `${m.name} (${m.nickname}${m.isLeader ? ", лидер" : ""}, рейтинг ${m.rating})`).join(" · ")}</p>
      <section className="mt-6 max-w-3xl" aria-label="Блокировка редактирования">
        <LockControl kind="team" id={teamId} locked={!!team.lockedAt} reason={team.lockReason} />
      </section>
      <section className="mt-8">
        <h2 className="font-display text-2xl font-bold text-ink-pool">Доска</h2>
        <p className="mt-1 text-sm text-ink-soft">Откройте карточку, чтобы увидеть описание, файлы, комментарии и историю или заблокировать одну задачу.</p>
        <Kanban teacher teamId={teamId} members={memberList} tasks={tasks} sprint={openSprint} />
      </section>
      <section className="mt-8">
        <h2 className="font-display text-2xl font-bold text-ink-pool">Спринты</h2>
        <div className="mt-3">
          <Sprints teacher teamId={teamId} sprints={sprints} tasks={tasks} members={memberList} />
        </div>
      </section>
      <section className="mt-8">
        <h2 className="font-display text-2xl font-bold text-ink-pool">Чат команды</h2>
        <div className="mt-3">
          <TeamChat teamId={teamId} me={u.id} readOnly />
        </div>
      </section>
    </div>
  );
}
