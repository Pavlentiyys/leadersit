import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { CreateGroupForm, CreateTeacherForm, GroupRowView, PublishButton, TeacherRowView, ThresholdForm } from "@/components/admin/admin-panels";
import { SignOutButton } from "@/components/sign-out-button";
import { describeAdminAction } from "@/domain/admin";
import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { adminJournal, getSettings, listGroups, listModulesWithVersions, listTeachers } from "@/server/services/admin";

export const metadata: Metadata = { title: "Мини-админка" };

const tf = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

const SECTIONS = [
  ["groups", "Группы"],
  ["teachers", "Преподаватели"],
  ["modules", "Модули"],
  ["settings", "Настройки"],
  ["journal", "Журнал"],
] as const;

export default function AdminPage() {
  return (
    <div className="min-h-[100dvh]">
      <header className="border-b border-ink-pool/10 bg-paper">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between gap-3 px-5 sm:px-8 lg:px-12">
          <Wordmark />
          <div className="flex items-center gap-2">
            <Link href="/teacher" className="hidden font-semibold text-ink-pool underline sm:inline">
              Кабинет преподавателя
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 lg:px-12">
        <h1 className="font-display text-4xl font-bold text-ink-pool">Мини-админка</h1>
        <nav aria-label="Разделы админки" className="relative -mx-5 mt-4 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          <ul className="flex gap-2 whitespace-nowrap">
            {SECTIONS.map(([id, title]) => (
              <li key={id}>
                <a href={`#${id}`} className="inline-flex h-10 items-center rounded-full border border-ink-pool/20 px-4 text-sm font-semibold text-ink-pool hover:bg-ink-pool/6">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
          <AdminBody />
        </Suspense>
      </main>
    </div>
  );
}

function Section({ id, title, lead, children }: { id: string; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-6">
      <h2 id={`${id}-h`} className="font-display text-3xl font-bold text-ink-pool">
        {title}
      </h2>
      {lead ? <div className="mt-1 max-w-[70ch] text-[0.95rem] text-ink-soft">{lead}</div> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

async function AdminBody() {
  const u = await requireUser(["admin"]);
  const actor = { id: u.id, role: u.role as Role };
  const [{ course, groups }, teachers, mods, cfg, journal] = await Promise.all([
    listGroups(actor),
    listTeachers(actor),
    listModulesWithVersions(actor),
    getSettings(actor),
    adminJournal(actor, 50),
  ]);
  const groupOptions = groups.map((g) => ({ id: g.id, name: g.name }));

  return (
    <div className="mt-8 flex flex-col gap-14">
      <Section id="groups" title="Группы" lead={`Курс «${course.title}», ${course.semester}. Коды приглашения и расписание группы ведёт её преподаватель.`}>
        <CreateGroupForm />
        {groups.length === 0 ? <p className="mt-4 text-ink-soft">Групп пока нет.</p> : null}
        <ul className="mt-4 grid gap-2 lg:grid-cols-2">
          {groups.map((g) => (
            <GroupRowView key={`${g.id}:${g.name}`} group={{ id: g.id, name: g.name, students: g.students, teachers: g.teachers }} />
          ))}
        </ul>
      </Section>

      <Section
        id="teachers"
        title="Преподаватели"
        lead="Аккаунт создаётся сразу подтверждённым, со случайным паролем, который никто не знает. Преподавателю уходит письмо со ссылкой: он сам задаёт пароль. Ссылка действует 1 час — если истекла, отправьте ещё раз."
      >
        <CreateTeacherForm />
        {teachers.length === 0 ? <p className="mt-4 text-ink-soft">Преподавателей пока нет.</p> : null}
        <ul className="mt-4 grid gap-2 lg:grid-cols-2">
          {teachers.map((t) => (
            <TeacherRowView key={t.id} teacher={{ id: t.id, name: t.name, email: t.email, groupIds: t.groupIds, signedIn: t.signedIn }} groups={groupOptions} />
          ))}
        </ul>
      </Section>

      <Section
        id="modules"
        title="Модули"
        lead={
          <>
            Контент модулей задаётся в коде (<code>src/content/seed</code>). Публикация проверяет его и создаёт новую неизменяемую версию, только если содержимое
            изменилось. <b className="text-ink">Начатые попытки доигрываются на своей версии</b>; новую видят только новые попытки.
          </>
        }
      >
        <PublishButton />
        <ul className="mt-5 grid items-start gap-3 lg:grid-cols-2">
          {mods.map((m) => (
            <li key={m.id} className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet">
              <h3 className="font-display text-2xl font-bold text-ink">
                <span className="text-coral tnum">M{m.order}.</span> {m.title}
              </h3>
              <p className="mt-1 text-sm text-ink-soft">
                {m.current ? (
                  <>
                    Текущая версия <b className="text-ink tnum">{m.current.versionNo}</b> · опубликована {tf.format(m.current.publishedAt)}
                    {m.current.publishedBy ? ` · ${m.current.publishedBy}` : ""}
                  </>
                ) : (
                  "Не опубликован"
                )}
              </p>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-ink-pool">История версий ({m.history.length})</summary>
                <div className="relative mt-2 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Версии модуля {m.title}</caption>
                    <thead className="text-ink-soft">
                      <tr>
                        <th className="py-1.5 pr-3 font-semibold">Версия</th>
                        <th className="py-1.5 pr-3 font-semibold">Опубликована</th>
                        <th className="py-1.5 pr-3 font-semibold">Кем</th>
                        <th className="py-1.5 pr-3 font-semibold">Хеш</th>
                        <th className="py-1.5 text-right font-semibold">Идут попытки</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.history.map((v) => (
                        <tr key={v.id} className="border-t border-ink-pool/8">
                          <td className="py-1.5 pr-3 font-semibold text-ink tnum">
                            {v.versionNo}
                            {v.current ? <span className="ml-1.5 font-normal text-ok">текущая</span> : null}
                          </td>
                          <td className="py-1.5 pr-3 whitespace-nowrap text-ink tnum">{tf.format(v.publishedAt)}</td>
                          <td className="py-1.5 pr-3 text-ink">{v.publishedBy ?? "—"}</td>
                          <td className="py-1.5 pr-3 font-mono text-xs text-ink-soft">{v.sha}</td>
                          <td className="py-1.5 text-right text-ink tnum">{v.inProgress}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="settings"
        title="Настройки"
        lead="Порог — минимальный средний учебный рейтинг участников, при котором команда начинает работу. Новое значение применяется к будущим проверкам (создание команды, приём заявки, изменение рейтинга); уже сформированные команды и прошлые решения задним числом не пересматриваются."
      >
        <div className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:max-w-xl">
          <ThresholdForm value={cfg.teamThreshold} />
        </div>
      </Section>

      <Section id="journal" title="Журнал администратора" lead="Последние 50 действий администраторов.">
        <ol className="flex flex-col gap-1.5 rounded-[var(--radius-sheet)] bg-paper p-5 text-[0.95rem] shadow-sheet">
          {journal.length === 0 ? <li className="text-ink-soft">Пока пусто.</li> : null}
          {journal.map((a) => (
            <li key={a.id} className="text-ink">
              <span className="text-ink-soft tnum">{tf.format(a.at)}</span> · <b>{a.actorName ?? "система"}</b> {describeAdminAction(a.action, a.meta ?? {})}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
