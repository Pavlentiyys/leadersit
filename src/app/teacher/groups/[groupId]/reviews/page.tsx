import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CloseRoundButton, OpenRoundForm } from "@/components/teacher/peer-panel";
import { GroupTabs, TeacherShell } from "@/components/teacher/shell";
import { CRITERIA } from "@/domain/peer";
import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { groupRounds, type RoundReport } from "@/server/services/peer";
import { teacherGroups } from "@/server/services/teacher";

export const metadata: Metadata = { title: "Peer-review" };
const df = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });
const n1 = (n: number) => n.toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** FR-12 for the teacher: set the rules, watch progress, close the round, read the reviews. */
export default function ReviewsPage({ params }: PageProps<"/teacher/groups/[groupId]/reviews">) {
  return (
    <TeacherShell>
      <Rounds params={params} />
    </TeacherShell>
  );
}

async function Rounds({ params }: Pick<PageProps<"/teacher/groups/[groupId]/reviews">, "params">) {
  const { groupId } = await params;
  const u = await requireUser(["teacher", "admin"]);
  const actor = { id: u.id, role: u.role as Role };
  if (!z.uuid().safeParse(groupId).success) notFound();
  const group = (await teacherGroups(actor)).find((g) => g.id === groupId);
  if (!group) notFound();
  const rounds = await groupRounds(actor, groupId);
  const open = rounds.find((r) => !r.round.closedAt);
  const past = rounds.filter((r) => r.round.closedAt);
  return (
    <div className="mt-4 flex flex-col gap-10">
      <div>
        <h1 className="font-display text-4xl font-bold text-ink-pool">{group.name}</h1>
        <GroupTabs groupId={groupId} active="reviews" />
      </div>
      <section>
        <h2 className="font-display text-2xl font-bold text-ink-pool">{open ? "Сейчас идёт" : "Новый раунд"}</h2>
        <div className="mt-3">{open ? <RoundCard report={open} /> : <OpenRoundForm groupId={groupId} />}</div>
      </section>
      {past.length ? (
        <section>
          <h2 className="font-display text-2xl font-bold text-ink-pool">Завершённые</h2>
          <div className="mt-3 flex flex-col gap-4">
            {past.map((r) => (
              <RoundCard key={r.round.id} report={r} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function RoundCard({ report: { round, assigned, submitted, students } }: { report: RoundReport }) {
  const rules = [
    round.scope === "team" ? "внутри команд" : `внутри группы, по ${round.perStudent} на студента`,
    round.anonymous ? "авторы скрыты от студентов" : "авторы видны студентам",
    round.bonusPoints ? `+${round.bonusPoints} к рейтингу за все сданные отзывы` : "на рейтинг не влияет",
    round.deadlineAt ? `сдать до ${df.format(round.deadlineAt)}` : null,
    round.closedAt ? `завершён ${df.format(round.closedAt)}` : null,
  ].filter(Boolean);
  return (
    <article className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-xl font-bold text-ink">{round.title}</h3>
          <p className="mt-1 text-sm text-ink-soft">{rules.join(" · ")}</p>
          <p className="mt-1 font-semibold text-ink">
            Сдано {submitted} из {assigned}
          </p>
        </div>
        {round.closedAt ? null : <CloseRoundButton roundId={round.id} missing={assigned - submitted} />}
      </div>
      <div className="relative mt-4 overflow-x-auto">
        <table className="w-full min-w-[46rem] text-left text-[0.95rem]">
          <caption className="sr-only">Peer-review «{round.title}»: студенты</caption>
          <thead className="border-b border-ink-pool/10 text-sm text-ink-soft">
            <tr>
              <th className="py-2 pr-4 font-semibold">Студент</th>
              <th className="px-4 py-2 text-right font-semibold">Сдал(а) отзывов</th>
              {CRITERIA.map((c) => (
                <th key={c.key} className="px-4 py-2 text-right font-semibold" title={c.hint}>
                  {c.title}
                </th>
              ))}
              <th className="px-4 py-2 text-right font-semibold">Средняя</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id} className="border-b border-ink-pool/6 text-ink last:border-0">
                <td className="py-2 pr-4 font-semibold">{s.name}</td>
                <td className={`px-4 py-2 text-right tnum ${s.written < s.toWrite ? "font-semibold text-danger" : ""}`}>
                  {s.written} из {s.toWrite}
                </td>
                {CRITERIA.map((c) => (
                  <td key={c.key} className="px-4 py-2 text-right tnum">
                    {s.summary ? n1(s.summary.byCriterion[c.key]) : "—"}
                  </td>
                ))}
                <td className="px-4 py-2 text-right font-semibold tnum">{s.summary ? n1(s.summary.average) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {submitted ? (
        <details className="mt-3">
          <summary className="cursor-pointer font-semibold text-ink-pool underline">Прочитать отзывы</summary>
          <ul className="mt-3 flex flex-col gap-4">
            {students
              .filter((s) => s.received.length)
              .map((s) => (
                <li key={s.id}>
                  <p className="font-semibold text-ink">О студенте: {s.name}</p>
                  <ul className="mt-1 flex flex-col gap-1">
                    {s.received.map((r, i) => (
                      <li key={i} className="rounded-2xl bg-paper-deep/60 px-4 py-2 text-ink">
                        <span className="text-sm text-ink-soft">{r.author}:</span> {r.comment}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
          </ul>
        </details>
      ) : null}
    </article>
  );
}
