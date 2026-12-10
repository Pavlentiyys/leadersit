"use client";
import { useState, useTransition, type ReactNode } from "react";
import { cancelSprintAction, closeSprintAction, createSprintAction, saveCeremoniesAction, savePlanningAction, sprintTaskAction, startSprintAction } from "@/actions/team";
import { closeProblems, sprintDays, sprintProgress, SPRINT_MAX_DAYS, SPRINT_STATUS_LABEL, velocity, type SprintStatus } from "@/domain/sprint";
import { plural } from "@/lib/plural";
import type { BoardTask } from "./kanban";

/** FR-13: a sprint as the page hands it to the client (dates as ISO strings). */
export type SprintView = {
  id: string;
  number: number;
  name: string;
  goal: string;
  status: SprintStatus;
  startsAt: string;
  endsAt: string;
  scrumMasterId: string | null;
  scrumMaster: string | null;
  planningNotes: string;
  reviewNotes: string;
  retroWell: string;
  retroImprove: string;
  retroActions: string;
  committed: number | null;
  completed: number | null;
};
type Member = { id: string; nickname: string };
type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, done?: () => void) => void;

const DAY = 24 * 3600_000;
const STATUS: Record<string, string> = { backlog: "Backlog", todo: "To Do", in_progress: "In Progress", review: "Review", done: "Done" };
// sprint dates are calendar days stored as UTC midnight
const dayFmt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });
const range = (a: string, b: string) => `${dayFmt.format(new Date(a))} — ${dayFmt.format(new Date(b))}`;
const isoDay = (iso: string) => iso.slice(0, 10);
const todayMsk = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);

/**
 * The team's sprints: plan one (goal, dates, Scrum Master, tasks), run it, close it with a review and
 * a retrospective. Students edit unless the teacher locked the team; the teacher reads (`teacher`).
 */
export function Sprints({ teamId, sprints, tasks, members, locked = false, teacher = false }: { teamId: string; sprints: SprintView[]; tasks: BoardTask[]; members: Member[]; locked?: boolean; teacher?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run: Run = (fn, done) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Не получилось");
      else done?.();
    });

  const editable = !teacher && !locked;
  const open = sprints.find((s) => s.status !== "closed") ?? null;
  const closed = sprints.filter((s) => s.status === "closed");
  const pace = velocity(closed);
  const pool = tasks.filter((t) => t.status !== "done" && !t.lockedAt && (!open || t.sprintId !== open.id));
  const next = (sprints[0]?.number ?? 0) + 1;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="max-w-[62ch] text-ink-soft">
          Спринт — отрезок до {SPRINT_MAX_DAYS} дней. На планировании команда выбирает цель и задачи, в конце показывает результат (обзор) и разбирает, как работала (ретроспектива). Итоги церемоний сохраняются здесь.
        </p>
        {pace !== null ? (
          <p className="font-semibold text-ink">
            Скорость команды: <span className="tnum">{pace.toLocaleString("ru-RU")}</span> {Number.isInteger(pace) ? plural(pace, "задача", "задачи", "задач") : "задачи"} за спринт
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {open ? (
        <OpenSprint key={open.id} sprint={open} tasks={tasks.filter((t) => t.sprintId === open.id)} pool={pool} members={members} editable={editable} pending={pending} run={run} />
      ) : editable ? (
        <section className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:p-6" aria-labelledby="plan-title">
          <h2 id="plan-title" className="font-display text-2xl font-bold text-ink-pool">
            Планирование спринта {next}
          </h2>
          <PlanForm members={members} pool={pool} withTasks initial={{ name: `Спринт ${next}` }} pending={pending} submitLabel="Запланировать спринт" onSubmit={(input, taskIds) => run(() => createSprintAction(teamId, input, taskIds))} />
        </section>
      ) : (
        <p className="text-ink-soft">{teacher ? "Сейчас у команды нет открытого спринта." : "Пока доска заблокирована, новый спринт не запланировать."}</p>
      )}

      {closed.length ? (
        <section aria-labelledby="closed-title">
          <h2 id="closed-title" className="font-display text-2xl font-bold text-ink-pool">
            Завершённые спринты
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {closed.map((s) => (
              <li key={s.id}>
                <ClosedSprint sprint={s} tasks={tasks.filter((t) => t.sprintId === s.id)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/* ───────── planning ───────── */

type PlanInitial = Partial<Pick<SprintView, "name" | "goal" | "scrumMasterId" | "planningNotes">> & { startsAt?: string; endsAt?: string };

function PlanForm({
  members,
  pool,
  withTasks = false,
  initial,
  pending,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  members: Member[];
  pool: BoardTask[];
  withTasks?: boolean;
  initial: PlanInitial;
  pending: boolean;
  submitLabel: string;
  onSubmit: (input: Record<string, unknown>, taskIds: string[]) => void;
  onCancel?: () => void;
}) {
  const [startsAt, setStartsAt] = useState(initial.startsAt ?? todayMsk());
  const [endsAt, setEndsAt] = useState(initial.endsAt ?? addDays(initial.startsAt ?? todayMsk(), 13));
  const days = startsAt && endsAt ? sprintDays(new Date(startsAt), new Date(endsAt)) : 0;
  const datesWrong = days < 1 || days > SPRINT_MAX_DAYS;

  return (
    <form
      className="mt-4 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        onSubmit(
          { name: f.get("name"), goal: f.get("goal"), startsAt, endsAt, scrumMasterId: f.get("scrumMasterId") || null, planningNotes: f.get("planningNotes") },
          f.getAll("task").map(String),
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Название">
          <input name="name" className="field" required minLength={3} maxLength={60} defaultValue={initial.name} />
        </Label>
        <Label text="Scrum Master">
          <select name="scrumMasterId" className="field" defaultValue={initial.scrumMasterId ?? ""}>
            <option value="">— не назначен</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nickname}
              </option>
            ))}
          </select>
        </Label>
      </div>
      <Label text="Цель спринта">
        <input name="goal" className="field" maxLength={300} defaultValue={initial.goal} placeholder="Что команда покажет в конце спринта" />
      </Label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Начало">
          <input type="date" className="field" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        </Label>
        <Label text="Конец">
          <input type="date" className="field" required value={endsAt} min={startsAt} onChange={(e) => setEndsAt(e.target.value)} aria-invalid={datesWrong || undefined} aria-describedby="sprint-days" />
        </Label>
      </div>
      <p id="sprint-days" className={`-mt-2 text-sm tnum ${datesWrong ? "font-semibold text-danger" : "text-ink-soft"}`}>
        {days < 1 ? "Конец раньше начала" : `${days} ${plural(days, "день", "дня", "дней")}${days > SPRINT_MAX_DAYS ? ` — больше ${SPRINT_MAX_DAYS}` : ""}`}
      </p>

      {withTasks ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold text-ink">Задачи в спринт</legend>
          {pool.length === 0 ? <p className="text-sm text-ink-soft">Свободных задач нет — добавьте их на доске, а в спринт можно взять и позже.</p> : null}
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {pool.map((t) => (
              <li key={t.id}>
                <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-paper-deep/60 px-3 py-2 text-sm text-ink has-[:checked]:bg-ink-pool/10">
                  <input type="checkbox" name="task" value={t.id} className="mt-1 size-4 accent-[var(--ink-pool)]" />
                  <span>
                    <span className="font-semibold tnum">#{t.number}</span> {t.title}
                    <span className="block text-ink-soft">
                      {STATUS[t.status]}
                      {t.assignee ? ` · ${t.assignee}` : ""}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}

      <Label text="Итоги планирования">
        <textarea name="planningNotes" rows={4} maxLength={4000} className="field h-auto min-h-28 resize-y py-3 leading-relaxed" defaultValue={initial.planningNotes} placeholder="Что взяли и почему, оценки, риски, договорённости" />
      </Label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-ink" disabled={pending || datesWrong}>
          {submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className="btn-line" onClick={onCancel}>
            Не менять
          </button>
        ) : null}
      </div>
    </form>
  );
}

/* ───────── the open sprint ───────── */

function OpenSprint({ sprint, tasks, pool, members, editable, pending, run }: { sprint: SprintView; tasks: BoardTask[]; pool: BoardTask[]; members: Member[]; editable: boolean; pending: boolean; run: Run }) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState("");
  const progress = sprintProgress(tasks.map((t) => t.status));
  const days = sprintDays(new Date(sprint.startsAt), new Date(sprint.endsAt));

  return (
    <section className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:p-6" aria-labelledby="sprint-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="sprint-title" className="font-display text-3xl font-bold text-ink-pool">
            {sprint.name}
          </h2>
          <p className="mt-1 text-ink-soft">
            {range(sprint.startsAt, sprint.endsAt)} · {days} {plural(days, "день", "дня", "дней")} · Scrum Master: {sprint.scrumMaster ?? "не назначен"}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${sprint.status === "active" ? "bg-ink-pool text-on-ink" : "bg-saffron/25 text-ink"}`}>{SPRINT_STATUS_LABEL[sprint.status]}</span>
      </div>

      {editing ? (
        <PlanForm
          members={members}
          pool={pool}
          initial={{ ...sprint, startsAt: isoDay(sprint.startsAt), endsAt: isoDay(sprint.endsAt) }}
          pending={pending}
          submitLabel="Сохранить план"
          onSubmit={(input) => run(() => savePlanningAction(sprint.id, input), () => setEditing(false))}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          {sprint.goal ? (
            <p className="mt-4 max-w-[70ch] text-lg text-ink">
              <b>Цель:</b> {sprint.goal}
            </p>
          ) : null}
          <div className="mt-4 max-w-xl">
            <div className="flex justify-between text-sm font-semibold text-ink">
              <span>Готово</span>
              <span className="tnum">
                {progress.done} из {progress.total}
              </span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-ink-pool/10" role="progressbar" aria-label="Готовность спринта" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
              <div className="h-full rounded-full bg-ink-pool transition-[width] duration-500" style={{ width: `${progress.percent}%` }} />
            </div>
          </div>
          <Note title="Итоги планирования" text={sprint.planningNotes} />
          {editable ? (
            <button type="button" className="btn-line btn-sm mt-4" onClick={() => setEditing(true)}>
              Изменить план
            </button>
          ) : null}
        </>
      )}

      <h3 className="mt-6 font-display text-xl font-bold text-ink">Задачи спринта</h3>
      {tasks.length === 0 ? <p className="mt-2 text-ink-soft">В спринте пока нет задач.</p> : null}
      <ul className="mt-2 flex flex-col gap-1.5">
        {tasks.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper-deep/60 px-3 py-2">
            <span className="text-ink">
              <span className="font-semibold tnum">#{t.number}</span> {t.title}
              <span className="text-ink-soft">
                {" "}
                · {STATUS[t.status]}
                {t.assignee ? ` · ${t.assignee}` : ""}
              </span>
            </span>
            {editable && !t.lockedAt ? (
              <button type="button" className="text-sm font-semibold text-ink-soft underline underline-offset-4 hover:text-ink" disabled={pending} onClick={() => run(() => sprintTaskAction(sprint.id, t.id, false))}>
                Убрать
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {editable && pool.length ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <Label text="Взять в спринт" className="flex-1">
            <select className="field field-sm" value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="">— выберите задачу</option>
              {pool.map((t) => (
                <option key={t.id} value={t.id}>
                  #{t.number} {t.title}
                </option>
              ))}
            </select>
          </Label>
          <button type="button" className="btn-line btn-sm" disabled={pending || !adding} onClick={() => run(() => sprintTaskAction(sprint.id, adding, true), () => setAdding(""))}>
            Добавить
          </button>
        </div>
      ) : null}

      {sprint.status === "planning" ? (
        editable ? (
          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" className="btn-ink" disabled={pending || tasks.length === 0} onClick={() => run(() => startSprintAction(sprint.id))}>
              Начать спринт
            </button>
            <button type="button" className="btn-line" disabled={pending} onClick={() => confirm(`Отменить «${sprint.name}»? Задачи вернутся в общий список.`) && run(() => cancelSprintAction(sprint.id))}>
              Отменить спринт
            </button>
            {tasks.length === 0 ? <p className="w-full text-sm text-ink-soft">Чтобы начать, возьмите в спринт хотя бы одну задачу.</p> : null}
          </div>
        ) : null
      ) : editable ? (
        <Ceremonies sprint={sprint} unfinished={progress.total - progress.done} pending={pending} run={run} />
      ) : (
        <CeremonyNotes sprint={sprint} />
      )}
    </section>
  );
}

/** Sprint review and retrospective for a running sprint: drafts are saved, closing needs both. */
function Ceremonies({ sprint, unfinished, pending, run }: { sprint: SprintView; unfinished: number; pending: boolean; run: Run }) {
  const [v, setV] = useState({ reviewNotes: sprint.reviewNotes, retroWell: sprint.retroWell, retroImprove: sprint.retroImprove, retroActions: sprint.retroActions });
  const [saved, setSaved] = useState(false);
  const problems = closeProblems(v);
  const field = (k: keyof typeof v, label: string, placeholder: string, rows = 3) => (
    <Label text={label}>
      <textarea rows={rows} maxLength={k === "reviewNotes" ? 4000 : 2000} className="field h-auto min-h-24 resize-y py-3 leading-relaxed" value={v[k]} placeholder={placeholder} onChange={(e) => (setV({ ...v, [k]: e.target.value }), setSaved(false))} />
    </Label>
  );

  return (
    <div className="mt-8 border-t border-ink-pool/15 pt-6">
      <h3 className="font-display text-xl font-bold text-ink">Обзор спринта</h3>
      <div className="mt-3">{field("reviewNotes", "Что показали и что приняли", "Что получилось к концу спринта, что показали преподавателю или заказчику, что не приняли и почему", 4)}</div>
      <h3 className="mt-6 font-display text-xl font-bold text-ink">Ретроспектива</h3>
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        {field("retroWell", "Что прошло хорошо", "Что повторим")}
        {field("retroImprove", "Что улучшить", "Что мешало")}
        {field("retroActions", "Что делаем дальше", "Конкретные шаги и кто за них отвечает")}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-line" disabled={pending} onClick={() => run(() => saveCeremoniesAction(sprint.id, v), () => setSaved(true))}>
          Сохранить черновик
        </button>
        <button
          type="button"
          className="btn-ink"
          disabled={pending || problems.length > 0}
          onClick={() =>
            confirm(`Завершить «${sprint.name}»? Итоги больше нельзя будет изменить.${unfinished ? ` Незавершённые задачи (${unfinished}) вернутся в общий список.` : ""}`) && run(() => closeSprintAction(sprint.id, v))
          }
        >
          Завершить спринт
        </button>
        {saved ? (
          <span className="text-sm text-ink-soft" role="status">
            Черновик сохранён
          </span>
        ) : null}
      </div>
      {problems.length ? (
        <ul className="mt-2 list-disc pl-5 text-sm text-ink-soft">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/* ───────── read-only ───────── */

function CeremonyNotes({ sprint }: { sprint: SprintView }) {
  const retro = sprint.retroWell || sprint.retroImprove || sprint.retroActions;
  if (!sprint.reviewNotes && !retro) return sprint.status === "active" ? <p className="mt-6 text-ink-soft">Обзор и ретроспективу команда ещё не записала.</p> : null;
  return (
    <div className="mt-6 border-t border-ink-pool/15 pt-4">
      <Note title="Обзор спринта" text={sprint.reviewNotes} />
      {retro ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Note title="Что прошло хорошо" text={sprint.retroWell} />
          <Note title="Что улучшить" text={sprint.retroImprove} />
          <Note title="Что делаем дальше" text={sprint.retroActions} />
        </div>
      ) : null}
    </div>
  );
}

function ClosedSprint({ sprint, tasks }: { sprint: SprintView; tasks: BoardTask[] }) {
  return (
    <details className="group rounded-[var(--radius-sheet)] bg-paper shadow-sheet">
      <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-4 marker:content-none">
        <span className="font-display text-xl font-bold text-ink">
          <span aria-hidden="true" className="mr-2 inline-block text-ink-soft transition-transform group-open:rotate-90">
            ›
          </span>
          {sprint.name}
        </span>
        <span className="text-ink-soft tnum">
          {range(sprint.startsAt, sprint.endsAt)} · сделано {sprint.completed ?? 0} из {sprint.committed ?? 0}
        </span>
      </summary>
      <div className="border-t border-ink-pool/10 px-5 pt-3 pb-5">
        <p className="text-ink">
          {sprint.goal ? (
            <>
              <b>Цель:</b> {sprint.goal} ·{" "}
            </>
          ) : null}
          Scrum Master: {sprint.scrumMaster ?? "не назначен"}
        </p>
        <Note title="Итоги планирования" text={sprint.planningNotes} />
        <CeremonyNotes sprint={sprint} />
        {tasks.length ? (
          <>
            <h4 className="mt-4 text-sm font-semibold text-ink">Сделано в спринте</h4>
            <ul className="mt-1 flex flex-col gap-0.5 text-ink">
              {tasks.map((t) => (
                <li key={t.id}>
                  <span className="font-semibold tnum">#{t.number}</span> {t.title}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </details>
  );
}

function Note({ title, text }: { title: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <div className="mt-4">
      <h4 className="text-sm font-semibold text-ink">{title}</h4>
      <p className="mt-1 max-w-[75ch] whitespace-pre-line text-ink">{text}</p>
    </div>
  );
}

function Label({ text, className = "", children }: { text: string; className?: string; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1 text-sm font-semibold text-ink ${className}`}>
      {text}
      {children}
    </label>
  );
}
