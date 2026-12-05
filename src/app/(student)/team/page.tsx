import type { Metadata } from "next";
import { Suspense } from "react";
import { Reveal } from "@/components/motion";
import { TeamLobby } from "@/components/team/team-lobby";
import { TeamSpace } from "@/components/team/team-space";
import { requireUser } from "@/server/dal/session";
import { listBoard } from "@/server/services/board";
import { myTeam, openTeamsForStudent, pendingRequests, teamCheck, teamMembersView, teamThreshold } from "@/server/services/teams";

export const metadata: Metadata = { title: "Команда" };

export default function TeamPage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 lg:px-12">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Team />
      </Suspense>
    </main>
  );
}

async function Team() {
  const user = await requireUser(["student"]);
  const actor = { id: user.id, role: "student" as const };
  const team = await myTeam(user.id);
  if (!team) {
    const [open, threshold] = await Promise.all([openTeamsForStudent(user.id), teamThreshold()]);
    return (
      <Reveal>
        <TeamLobby teams={open.map((t) => ({ id: t.id, name: t.name, members: t.members, status: t.status, requested: t.requested }))} threshold={threshold} />
      </Reveal>
    );
  }
  const [members, board, requests, check] = await Promise.all([teamMembersView(team.id, false), listBoard(actor, team.id), pendingRequests(team.id), teamCheck(team.id)]);
  return (
    <Reveal>
      <TeamSpace
      me={user.id}
      team={{ id: team.id, name: team.name, status: team.status, leaderId: team.leaderId }}
      members={members}
      board={board.map((t) => ({ ...t, deadline: t.deadline?.toISOString() ?? null, updatedAt: t.updatedAt.toISOString() }))}
      requests={requests.map((r) => ({ id: r.id, nickname: r.nickname ?? "—" }))}
      check={check}
      />
    </Reveal>
  );
}
