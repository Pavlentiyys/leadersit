import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityCharts } from "@/components/teacher/column-chart";
import { GroupTabs, TeacherShell } from "@/components/teacher/shell";
import { parsePeriod, type Figures } from "@/domain/analytics";
import { plural } from "@/lib/plural";
import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { groupReport } from "@/server/services/analytics";
import { TeamError } from "@/server/services/teams";

export const metadata: Metadata = { title: "Аналитика группы" };

/** FR-10: the teacher's analytics of one group, with the FR-11 exports of exactly what's on screen. */
export default function GroupPage(props: PageProps<"/teacher/groups/[groupId]">) {
  return (
    <TeacherShell>
      <Analytics {...props} />
    </TeacherShell>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function Analytics({ params, searchParams }: PageProps<"/teacher/groups/[groupId]">) {
  const [{ groupId }, q] = await Promise.all([params, searchParams]);
  const u = await requireUser(["teacher", "admin"]);
  const filter = { team: one(q.team), days: one(q.days), from: one(q.from), to: one(q.to) };
  const period = parsePeriod(filter);
  const r = await groupReport({ id: u.id, role: u.role as Role }, groupId, filter.team ?? null, period).catch((e) => {
    if (e instanceof TeamError) notFound();
    throw e;
  });

  const base = `/teacher/groups/${groupId}`;
  const query = (over: Record<string, string | undefined>) => {
    const own = period.preset === "custom" ? { from: period.fromInput, to: period.toInput } : { days: period.preset };
    const entries = Object.entries({ team: filter.team, ...own, ...over }).filter((e): e is [string, string] => !!e[1]);
    return new URLSearchParams(entries).toString();
  };
  const presetHref = (days: string) => `${base}?${new URLSearchParams({ ...(filter.team ? { team: filter.team } : {}), days })}`;
  const f = r.total;

  return (
    <div className="mt-4 flex flex-col gap-8">
      <div>
        <h1 className="font-display text-4xl font-bold text-ink-pool">{r.group.name}</h1>
        <GroupTabs groupId={groupId} active="analytics" />
      </div>

      {/* one row of filters, scoping everything below it */}
      <section aria-label="Фильтры" className="flex flex-wrap items-end gap-x-6 gap-y-4 rounded-[var(--radius-sheet)] bg-bath p-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-ink">Период</span>
          <div className="flex gap-1">
            {(
              [
                ["7", "7 дней"],
                ["30", "30 дней"],
                ["all", "Всё время"],
              ] as const
            ).map(([days, label]) => (
              <Link
                key={days}
                href={presetHref(days)}
                aria-current={period.preset === days ? "true" : undefined}
                className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold ${period.preset === days ? "bg-ink-pool text-on-ink" : "text-ink-pool hover:bg-ink-pool/8"}`}
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
        {/* keyed by the filters: after a preset link the fields must show the new values, not what was typed */}
        <form key={query({})} action={base} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            С
            <input type="date" name="from" className="field field-sm" defaultValue={period.fromInput} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            По
            <input type="date" name="to" className="field field-sm" defaultValue={period.toInput} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            Команда
            <select name="team" className="field field-sm min-w-44" defaultValue={r.team?.id ?? ""}>
              <option value="">Все команды</option>
              {r.choices.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          {/* kept only while the dates are empty — parsePeriod prefers dates */}
          <input type="hidden" name="days" value={period.preset === "custom" ? "30" : period.preset} />
          <button type="submit" className="btn-line btn-sm">
            Показать
          </button>
        </form>
        <div className="ml-auto flex gap-2">
          {(["xlsx", "pdf"] as const).map((format) => (
            <a key={format} href={`${base}/report?${query({ format })}`} className="btn-line btn-sm" download>
              <DownloadSimple size={18} weight="bold" aria-hidden="true" /> {format === "xlsx" ? "Excel" : "PDF"}
            </a>
          ))}
        </div>
      </section>

      <section aria-label="Главные показатели">
        <p className="text-ink-soft">
          {r.team ? `Команда «${r.team.name}»` : "Все команды группы"}, {r.period.label}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile label="Создано задач" value={f.created} />
          <Tile label="Завершено задач" value={f.completed} />
          <Tile label="Завершено в срок" value={f.onTimePct === null ? "—" : `${f.onTimePct}%`} note={f.onTimePct === null ? "нет задач со сроком" : `${f.onTime} из ${f.withDeadline} со сроком`} />
          <Tile label="Сейчас в работе" value={f.open} />
          <Tile label="Сейчас просрочено" value={f.overdue} />
          <Tile label="Сообщений в чате" value={f.messages} note={`и ${f.comments} ${plural(f.comments, "комментарий", "комментария", "комментариев")} к задачам`} />
        </dl>
        <p className="mt-3 max-w-3xl text-sm text-ink-soft">Активность в чате — количественный показатель: сама по себе она не доказывает качество работы. Оценку подтверждает преподаватель.</p>
      </section>

      <ActivityCharts unit={r.timeline.unit} buckets={r.timeline.buckets} />

      <Table
        title="Команды"
        head={["Команда", "Участников", "Ср. рейтинг"]}
        empty="В группе пока нет команд."
        rows={r.teams.map((t) => ({
          key: t.id,
          cells: [
            <Link key="n" href={`/teacher/teams/${t.id}`} className="font-semibold underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
              {t.name}
            </Link>,
            t.members,
            t.rating === null ? "—" : t.rating.toLocaleString("ru-RU"),
          ],
          figures: t.figures,
        }))}
      />
      <Table
        title="Студенты"
        hint="Задачи — те, где студент ответственный."
        head={["Студент", ...(r.team ? [] : ["Команда"]), "Рейтинг"]}
        empty="Здесь пока нет студентов."
        rows={r.students.map((s) => ({ key: s.id, cells: [<span key="n" className="font-semibold">{s.name}</span>, ...(r.team ? [] : [s.team]), s.rating], figures: s.figures }))}
      />
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="rounded-[var(--radius-sheet)] bg-paper p-4 shadow-sheet">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold text-ink">{value}</dd>
      {note ? <dd className="mt-0.5 text-sm text-ink-soft">{note}</dd> : null}
    </div>
  );
}

/** Figures per row. «Завершено» also gets a thin bar, all bars on one scale, to show how work is spread. */
function Table({ title, hint, head, rows, empty }: { title: string; hint?: string; head: string[]; rows: { key: string; cells: React.ReactNode[]; figures: Figures }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.figures.completed));
  return (
    <section>
      <h2 className="font-display text-2xl font-bold text-ink-pool">{title}</h2>
      {hint ? <p className="mt-1 text-sm text-ink-soft">{hint}</p> : null}
      {rows.length === 0 ? (
        <p className="mt-2 text-ink-soft">{empty}</p>
      ) : (
        <div className="relative mt-3 overflow-x-auto rounded-[var(--radius-sheet)] bg-paper shadow-sheet">
          <table className="w-full min-w-[56rem] text-left text-[0.95rem]">
            <caption className="sr-only">{title}</caption>
            <thead className="border-b border-ink-pool/10 text-sm text-ink-soft">
              <tr>
                {head.map((h, i) => (
                  <th key={h} className={`px-4 py-3 font-semibold ${i > 0 && h !== "Команда" ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
                <th className="w-48 px-4 py-3 font-semibold">Завершено</th>
                {["В срок", "В работе", "Просрочено", "Сообщений", "Комментариев"].map((h) => (
                  <th key={h} className="px-4 py-3 text-right font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, cells, figures: f }) => (
                <tr key={key} className="border-b border-ink-pool/6 text-ink last:border-0">
                  {cells.map((c, i) => (
                    <td key={i} className={`px-4 py-2.5 ${i > 0 && head[i] !== "Команда" ? "text-right tnum" : ""}`}>
                      {c}
                    </td>
                  ))}
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-right font-semibold tnum">{f.completed}</span>
                      <span className="h-2 flex-1" aria-hidden="true">
                        <span className="block h-full rounded-r-[4px] bg-tide" style={{ width: `${(f.completed / max) * 100}%` }} />
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right tnum">{f.onTimePct === null ? "—" : `${f.onTimePct}%`}</td>
                  <td className="px-4 py-2.5 text-right tnum">{f.open}</td>
                  <td className={`px-4 py-2.5 text-right tnum ${f.overdue ? "font-semibold text-danger" : ""}`}>{f.overdue}</td>
                  <td className="px-4 py-2.5 text-right tnum">{f.messages}</td>
                  <td className="px-4 py-2.5 text-right tnum">{f.comments}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
