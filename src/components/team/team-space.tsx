"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { decideAction, leaveTeamAction } from "@/actions/team";
import type { TeamCheck } from "@/domain/progress";
import { Reveal } from "@/components/motion";
import { InviteLink } from "./invite-link";
import { Kanban, type BoardTask } from "./kanban";
import { LockNotice } from "./lock-notice";
import { Sprints, type SprintView } from "./sprints";
import { TeamChat } from "./team-chat";

type Member = { userId: string; nickname: string; teamRole: string; rating: number; isLeader: boolean };

export function TeamSpace({
  me,
  team,
  members,
  board,
  sprints,
  requests,
  check,
  inviteToken,
}: {
  me: string;
  team: { id: string; name: string; status: string; leaderId: string | null; locked: boolean; lockReason: string | null };
  members: Member[];
  board: BoardTask[];
  sprints: SprintView[];
  requests: { id: string; nickname: string }[];
  check: TeamCheck;
  /** only the leader gets it: the invite link is theirs to share or reset */
  inviteToken?: string | null;
}) {
  const [tab, setTab] = useState<"board" | "sprints" | "chat" | "people">("board");
  const openSprint = sprints.find((s) => s.status !== "closed") ?? null;
  const memberList = members.map((m) => ({ id: m.userId, nickname: m.nickname }));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isLeader = team.leaderId === me;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold text-ink-pool">{team.name}</h1>
          <p className="mt-1 text-ink-soft">
            {members.length} из 5 · средний рейтинг {check.average.toLocaleString("ru-RU")}
          </p>
        </div>
        <div className="flex gap-1.5 rounded-full bg-ink-pool/6 p-1" role="tablist" aria-label="Разделы команды">
          {(
            [
              ["board", "Доска"],
              ["sprints", "Спринты"],
              ["chat", "Чат"],
              ["people", `Состав${requests.length ? ` · ${requests.length}` : ""}`],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? "bg-ink-pool text-on-ink" : "text-ink hover:bg-ink-pool/8"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {team.status !== "active" ? (
        <div className="mt-6 rounded-[var(--radius-sheet)] border-[1.5px] border-saffron bg-saffron/12 p-4 text-ink" role="status">
          <p className="font-semibold">{team.status === "forming" ? "Команда ещё собирается — доска и чат уже открыты." : "Команде нужна корректировка состава."}</p>
          <ul className="mt-1 list-disc pl-5">
            {check.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {team.locked ? (
        <div className="mt-6">
          <LockNotice reason={team.lockReason}>Преподаватель заблокировал доску и состав команды. Смотреть можно, менять нельзя; чат работает.</LockNotice>
        </div>
      ) : null}

      <Reveal key={tab} className="mt-6">
        {tab === "board" ? <Kanban teamId={team.id} tasks={board} members={memberList} me={me} locked={team.locked} sprint={openSprint} /> : null}
        {tab === "sprints" ? <Sprints teamId={team.id} sprints={sprints} tasks={board} members={memberList} locked={team.locked} /> : null}
        {tab === "chat" ? <TeamChat teamId={team.id} me={me} /> : null}
        {tab === "people" ? (
          <div className="grid gap-8 lg:grid-cols-2">
            <ul className="flex flex-col gap-2">
              {members.map((m) => (
                <li key={m.userId} className="flex items-center justify-between rounded-2xl bg-paper px-4 py-3 shadow-sheet">
                  <span>
                    <Link href={`/u/${encodeURIComponent(m.nickname)}`} className="font-bold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">{m.nickname}</Link> <span className="text-ink-soft">· {m.isLeader ? "лидер" : m.teamRole}</span>
                  </span>
                  <span className="font-display text-xl font-bold text-ink tnum" aria-label={`Рейтинг ${m.rating}`}>
                    {m.rating}
                  </span>
                </li>
              ))}
            </ul>
            <div>
              <h2 className="font-display text-2xl font-bold text-ink-pool">Заявки</h2>
              {requests.length === 0 ? <p className="mt-2 text-ink-soft">Новых заявок нет.</p> : null}
              <ul className="mt-3 flex flex-col gap-2">
                {requests.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 rounded-2xl bg-paper px-4 py-3 shadow-sheet">
                    <Link href={`/u/${encodeURIComponent(r.nickname)}`} className="font-bold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink" aria-label={`${r.nickname} — открыть профиль`}>{r.nickname}</Link>
                    {isLeader && !team.locked ? (
                      <span className="flex gap-2">
                        <button type="button" className="btn-ink h-10 px-4" disabled={pending} onClick={() => start(async () => { const x = await decideAction(r.id, true); if (!x.ok) setError(x.error); })}>
                          Принять
                        </button>
                        <button type="button" className="btn-line h-10 px-4" disabled={pending} onClick={() => start(async () => { const x = await decideAction(r.id, false); if (!x.ok) setError(x.error); })}>
                          Отклонить
                        </button>
                      </span>
                    ) : (
                      <span className="text-sm text-ink-soft">{team.locked ? "решает преподаватель" : "решает лидер"}</span>
                    )}
                  </li>
                ))}
              </ul>
              {error ? <p className="mt-2 text-danger" role="alert">{error}</p> : null}
              {isLeader && inviteToken ? <InviteLink token={inviteToken} full={members.length >= 5} locked={team.locked} /> : null}
              {team.locked ? null : (
                <button type="button" className="mt-8 text-sm font-semibold text-danger underline" disabled={pending} onClick={() => confirm("Выйти из команды?") && start(async () => { const x = await leaveTeamAction(); if (!x.ok) setError(x.error); })}>
                  Выйти из команды
                </button>
              )}
            </div>
          </div>
        ) : null}
      </Reveal>
    </div>
  );
}
