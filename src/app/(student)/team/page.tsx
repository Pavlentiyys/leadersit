import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Reveal } from "@/components/motion";
import { TeamLobby } from "@/components/team/team-lobby";
import { TeamSpace } from "@/components/team/team-space";
import { plural } from "@/lib/plural";
import { requireUser } from "@/server/dal/session";
import { listBoard } from "@/server/services/board";
import { reviewsOwed } from "@/server/services/peer";
import { listSprints, sprintsForClient } from "@/server/services/sprints";
import { myTeam, openTeamsForStudent, pendingRequests, teamCheck, teamMembersView, teamThreshold } from "@/server/services/teams";

export const metadata: Metadata = { title: "Команда" };

export default function TeamPage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 lg:px-12">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <ReviewsReminder />
        <Team />
      </Suspense>
    </main>
  );
}

/** FR-12: a running peer-review concerns the whole group, team or no team. */
async function ReviewsReminder() {
  const user = await requireUser(["student"]);
  const owed = await reviewsOwed(user.id);
  if (!owed) return null;
  return (
    <p className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sheet)] border-[1.5px] border-saffron bg-saffron/12 px-4 py-3 text-ink">
      <span>
        <b>Идёт peer-review.</b> Осталось написать {owed} {plural(owed, "отзыв", "отзыва", "отзывов")}.
      </span>
      <Link href="/reviews" className="btn-line btn-sm">
        Написать
      </Link>
    </p>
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
        <TeamLobby teams={open.map((t) => ({ id: t.id, name: t.name, members: t.members, status: t.status, requested: t.requested, locked: !!t.lockedAt }))} threshold={threshold} />
      </Reveal>
    );
  }
  const [members, board, sprints, requests, check] = await Promise.all([teamMembersView(team.id, false), listBoard(actor, team.id), listSprints(actor, team.id), pendingRequests(team.id), teamCheck(team.id)]);
  return (
    <Reveal>
      <TeamSpace
      me={user.id}
      team={{ id: team.id, name: team.name, status: team.status, leaderId: team.leaderId, locked: !!team.lockedAt, lockReason: team.lockReason }}
      members={members}
      board={board.map((t) => ({ ...t, deadline: t.deadline?.toISOString() ?? null, lockedAt: t.lockedAt?.toISOString() ?? null, updatedAt: t.updatedAt.toISOString() }))}
      sprints={sprintsForClient(sprints)}
      requests={requests.map((r) => ({ id: r.id, nickname: r.nickname ?? "—" }))}
      check={check}
      inviteToken={team.leaderId === user.id ? team.inviteToken : null}
      />
    </Reveal>
  );
}
