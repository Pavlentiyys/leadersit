import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { InvitesPanel, SchedulePanel } from "@/components/teacher/group-admin";
import { PointsForm } from "@/components/teacher/points-form";
import { XpBoard } from "@/components/teacher/xp-board";
import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { headers } from "next/headers";
import { groupActivity, groupSchedule, groupStudents, groupTeams, listInvites, teacherGroups } from "@/server/services/teacher";
import { teacherGroupLeaderboard } from "@/server/services/leaderboard";
import { teamCheck } from "@/server/services/teams";

export const metadata: Metadata = { title: "Кабинет преподавателя" };
const tf = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

export default function TeacherPage() {
  return (
    <div className="min-h-[100dvh]">
      <header className="border-b border-ink-pool/10 bg-paper">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Wordmark />
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 lg:px-12">
        <h1 className="font-display text-4xl font-bold text-ink-pool">Кабинет преподавателя</h1>
        <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
          <Groups />
        </Suspense>
      </main>
    </div>
  );
}

const ACTION_LABEL: Record<string, string> = {
  "team.created": "создал(а) команду",
  "team.join_requested": "подал(а) заявку в команду",
  "team.join_approved": "принял(а) заявку",
  "team.join_rejected": "отклонил(а) заявку",
  "team.left": "вышел(ла) из команды",
  "team.joined_by_link": "вступил(а) в команду по ссылке-приглашению",
  "team.invite_reset": "сменил(а) ссылку-приглашение команды",
  "team.claimed": "возглавил(а) опустевшую команду",
  "team.disbanded": "вышел(ла) последним, пустая команда удалена",
  "team.status.active": "команда начала работу",
  "team.status.needs_adjustment": "команде нужна корректировка",
  "task.created": "создал(а) задачу",
  "task.moved": "перенёс(ла) задачу",
  "task.edited": "изменил(а) задачу",
  "team.locked": "заблокировал(а) команду",
  "team.unlocked": "разблокировал(а) команду",
  "task.locked": "заблокировал(а) задачу",
  "task.unlocked": "разблокировал(а) задачу",
  "sprint.created": "запланировал(а) спринт",
  "sprint.started": "начал(а) спринт",
  "sprint.closed": "завершил(а) спринт с обзором и ретроспективой",
  "sprint.cancelled": "отменил(а) спринт",
  "file.attached": "прикрепил(а) файл",
  "file.detached": "удалил(а) файл",
  "peer.opened": "начал(а) peer-review",
  "peer.reviewed": "сдал(а) отзыв peer-review",
  "peer.closed": "завершил(а) peer-review",
  "score.added": "начислил(а) баллы",
  "profile.updated": "обновил(а) профиль",
  "invite.created": "создал(а) код приглашения",
  "invite.revoked": "отозвал(а) код приглашения",
  "schedule.set": "изменил(а) расписание модуля",
  "gradebook.exported": "выгрузил(а) ведомость",
  "report.exported": "выгрузил(а) отчёт",
  "admin.group.created": "создал(а) группу",
  "admin.group.renamed": "переименовал(а) группу",
  "admin.teacher.assigned": "закрепил(а) преподавателя за группой",
  "admin.teacher.unassigned": "открепил(а) преподавателя от группы",
  "admin.teacher.created": "пригласил(а) преподавателя",
  "admin.teacher.invite_resent": "повторно отправил(а) приглашение преподавателю",
  "admin.modules.published": "опубликовал(а) модули",
  "admin.settings.team_threshold": "изменил(а) порог рейтинга команды",
};

async function Groups() {
  const u = await requireUser(["teacher", "admin"]);
  const actor = { id: u.id, role: u.role as Role };
  const gs = await teacherGroups(actor);
  if (!gs.length) return <p className="mt-6 text-ink-soft">За вами пока не закреплено ни одной группы.</p>;
  const activity = await groupActivity(actor, gs.map((g) => g.id), 60);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  return (
    <div className="mt-8 flex flex-col gap-14">
      {await Promise.all(
        gs.map(async (g) => {
          const [students, teams, invites, schedule, xpRows] = await Promise.all([
            groupStudents(actor, g.id),
            groupTeams(actor, g.id),
            listInvites(actor, g.id),
            groupSchedule(actor, g.id),
            teacherGroupLeaderboard(actor, g.id),
          ]);
          const checks = await Promise.all(teams.map((t) => teamCheck(t.id)));
          return (
            <section key={g.id} aria-labelledby={`group-${g.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id={`group-${g.id}`} className="font-display text-3xl font-bold text-ink-pool">
                  {g.name}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/teacher/groups/${g.id}`} className="btn-ink btn-sm">
                    Аналитика и отчёты
                  </Link>
                  <Link href={`/teacher/groups/${g.id}/reviews`} className="btn-line btn-sm">
                    Peer-review
                  </Link>
                  <a href={`/teacher/groups/${g.id}/gradebook`} className="btn-line btn-sm" download>
                    Скачать ведомость (CSV)
                  </a>
                </div>
              </div>
              <div className="mt-5 grid gap-8 xl:grid-cols-2">
                <InvitesPanel
                  groupId={g.id}
                  origin={origin}
                  invites={invites.map((i) => ({ id: i.id, code: i.code, uses: i.uses, maxUses: i.maxUses, expiresAt: i.expiresAt?.toISOString() ?? null, revokedAt: i.revokedAt?.toISOString() ?? null }))}
                />
                <SchedulePanel groupId={g.id} slots={schedule.map((m) => ({ id: m.id, order: m.order, title: m.title, opensAt: m.opensAt?.toISOString() ?? null, deadlineAt: m.deadlineAt?.toISOString() ?? null }))} />
              </div>
              <div className="mt-5 grid gap-8 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                {/* a phone gets one card per student; from a tablet up, the table */}
                <ul className="flex flex-col gap-2 md:hidden" aria-label={`Студенты группы ${g.name}`}>
                  {students.map((s) => (
                    <li key={s.id} className="rounded-2xl bg-paper px-4 py-3 shadow-sheet">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0">
                          {s.nickname ? (
                            <Link href={`/teacher/students/${encodeURIComponent(s.nickname)}`} className="font-semibold text-ink underline decoration-ink/30 underline-offset-4">
                              {s.name}
                            </Link>
                          ) : (
                            <span className="font-semibold text-ink">{s.name}</span>
                          )}
                          {s.nickname ? <span className="block truncate text-sm text-ink-soft">{s.nickname}</span> : null}
                        </span>
                        <span className="shrink-0 text-sm text-ink-soft">
                          рейтинг <b className="text-base text-ink tnum">{s.rating}</b>
                        </span>
                      </div>
                      <div className="mt-2">
                        <PointsForm studentId={s.id} name={s.name} />
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="relative hidden overflow-x-auto rounded-[var(--radius-sheet)] bg-paper shadow-sheet md:block">
                  <table className="w-full min-w-[46rem] text-left text-[0.95rem]">
                    <caption className="sr-only">Студенты группы {g.name}</caption>
                    <thead className="border-b border-ink-pool/10 text-sm text-ink-soft">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Студент</th>
                        <th className="px-4 py-3 font-semibold">Ник</th>
                        <th className="px-4 py-3 text-right font-semibold">Рейтинг</th>
                        <th className="px-4 py-3 font-semibold">Баллы</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((s) => (
                        <tr key={s.id} className="border-b border-ink-pool/6 last:border-0">
                          <td className="px-4 py-2.5 text-ink">
                            {s.nickname ? (
                              <Link href={`/teacher/students/${encodeURIComponent(s.nickname)}`} className="underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
                                {s.name}
                              </Link>
                            ) : (
                              s.name
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-ink-soft">{s.nickname}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-ink tnum">{s.rating}</td>
                          <td className="px-4 py-2.5">
                            <PointsForm studentId={s.id} name={s.name} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-ink-pool">Команды</h3>
                  {teams.length === 0 ? <p className="mt-2 text-ink-soft">Команды ещё не созданы.</p> : null}
                  <ul className="mt-3 flex flex-col gap-2">
                    {teams.map((t, i) => (
                      <li key={t.id} className="rounded-2xl bg-paper px-4 py-3 shadow-sheet">
                        <Link href={`/teacher/teams/${t.id}`} className="font-display text-lg font-bold text-ink underline">
                          {t.name}
                        </Link>
                        <p className="text-sm text-ink-soft">
                          {t.status === "active" ? "работает" : t.status === "forming" ? "собирается" : "требует корректировки"} · средний рейтинг {checks[i].average.toLocaleString("ru-RU")}
                        </p>
                        {checks[i].reasons.length && t.status !== "forming" ? <p className="mt-1 text-sm font-semibold text-danger">⚠ {checks[i].reasons.join(" ")}</p> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="mt-8">
                <XpBoard groupName={g.name} rows={xpRows} />
              </div>
            </section>
          );
        }),
      )}
      <section>
        <h2 className="font-display text-3xl font-bold text-ink-pool">Журнал действий</h2>
        <ol className="mt-4 flex flex-col gap-1.5 rounded-[var(--radius-sheet)] bg-paper p-5 text-[0.95rem] shadow-sheet">
          {activity.length === 0 ? <li className="text-ink-soft">Пока пусто.</li> : null}
          {activity.map((a) => (
            <li key={a.id} className="text-ink">
              <span className="text-ink-soft tnum">{tf.format(a.at)}</span> · <b>{a.actorName ?? "система"}</b> {ACTION_LABEL[a.action] ?? "выполнил(а) действие"}
              {a.meta && "number" in a.meta ? ` #${String(a.meta.number)}` : ""}
              {a.meta && "file" in a.meta ? ` «${String(a.meta.file)}»` : ""}
              {a.entity === "team" && a.meta && "team" in a.meta ? ` «${String(a.meta.team)}»` : ""}
              {a.entity === "peer_round" && a.meta && "title" in a.meta ? ` «${String(a.meta.title)}»` : ""}
              {a.meta && "points" in a.meta ? ` ${Number(a.meta.points) > 0 ? "+" : ""}${String(a.meta.points)} («${String(a.meta.reason)}»)` : ""}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
