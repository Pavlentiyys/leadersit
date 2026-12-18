import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RingTeam } from "@/components/brand";
import { JoinByInviteButton } from "@/components/team/invite-link";
import { requireUser } from "@/server/dal/session";
import { teamByInvite } from "@/server/services/teams";

export const metadata: Metadata = { title: "Приглашение в команду" };

/** Opened from a leader's invite link: who is in the team, and «Вступить» if the student can. */
export default function JoinTeamPage({ params }: PageProps<"/team/join/[token]">) {
  return (
    <main className="mx-auto w-full max-w-[40rem] px-5 py-10 sm:px-8">
      <Suspense fallback={<div className="h-72 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Invite params={params} />
      </Suspense>
    </main>
  );
}

async function Invite({ params }: { params: PageProps<"/team/join/[token]">["params"] }) {
  const { token } = await params;
  const user = await requireUser(["student"]);
  const view = await teamByInvite({ id: user.id, role: "student" }, token);
  if (view.state === "member") redirect("/team");

  if (view.state === "invalid" || view.state === "other-team") {
    return (
      <section className="rounded-[var(--radius-sheet)] bg-paper p-6 shadow-sheet">
        <h1 className="font-display text-3xl font-bold text-ink-pool">{view.state === "invalid" ? "Ссылка не работает" : "Ты уже в команде"}</h1>
        <p className="mt-2 text-ink">
          {view.state === "invalid"
            ? "Её сбросили, или команда из другой группы. Попроси у лидера новую ссылку."
            : `Ты состоишь в команде «${view.teamName}». По правилам курса команда одна — чтобы перейти, сначала выйди из неё.`}
        </p>
        <Link href="/team" className="btn-line mt-6 inline-flex">
          К своей команде
        </Link>
      </section>
    );
  }

  const { team } = view;
  return (
    <section className="rounded-[var(--radius-sheet)] bg-paper p-6 shadow-sheet">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink-soft">
        <RingTeam size={22} className="text-coral" />
        Приглашение в команду
      </p>
      <h1 className="mt-2 font-display text-[clamp(2rem,5vw,2.8rem)] leading-[1.05] font-bold text-ink-pool">{team.name}</h1>
      <p className="mt-1 text-ink-soft">{team.members.length} из 5</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {team.members.map((m) => (
          <li key={m.nickname} className="rounded-full bg-bath px-3 py-1 text-sm text-ink">
            <Link href={`/u/${encodeURIComponent(m.nickname)}`} className="font-semibold underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
              {m.nickname}
            </Link>
            {m.isLeader ? <span className="text-ink-soft"> · лидер</span> : null}
          </li>
        ))}
      </ul>
      {view.state === "open" ? (
        <JoinByInviteButton token={token} teamName={team.name} />
      ) : (
        <p className="mt-6 font-semibold text-ink" role="status">
          {view.state === "full" ? "В команде уже 5 человек — мест нет." : "Преподаватель заблокировал состав команды — вступить сейчас нельзя."}
        </p>
      )}
    </section>
  );
}
