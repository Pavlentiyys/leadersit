"use client";
import { LockSimple, Paperclip } from "@phosphor-icons/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { commentAction, createTaskAction, moveTaskAction, removeFileAction, taskDetailsAction, updateTaskAction } from "@/actions/team";
import { LockControl } from "@/components/teacher/lock-control";
import { FileChip, FilePicker, uploadFile } from "./files";
import { LockNotice } from "./lock-notice";

export type BoardTask = { id: string; number: number; title: string; description: string; status: string; deadline: string | null; assigneeId: string | null; assignee: string | null; lockedAt: string | null; files: number; sprintId?: string | null };
type Member = { id: string; nickname: string };

const COLUMNS = [
  ["backlog", "Backlog"],
  ["todo", "To Do"],
  ["in_progress", "In Progress"],
  ["review", "Review"],
  ["done", "Done"],
] as const;
const LABEL: Record<string, string> = Object.fromEntries(COLUMNS);
const dt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "Europe/Moscow" });
const dty = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Moscow" });
const isoDay = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow" }).format(ms);

/** "до 28 дек." this year, with the year otherwise; a missed deadline says so (done tasks never do). */
function deadlineText(deadline: string | Date, status: string, now: number) {
  const d = new Date(deadline);
  const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear();
  const late = status !== "done" && isoDay(d.getTime()) < isoDay(now);
  return `до ${(sameYear ? dt : dty).format(d)}${late ? ", просрочена" : ""}`;
}
const dtt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

/**
 * The team's board. Students edit it unless the teacher locked the team (`locked`) or a task;
 * the teacher reads it and locks (`teacher`). The server enforces all of this — see board.ts.
 */
export function Kanban({
  teamId,
  tasks: all,
  members,
  me = null,
  locked = false,
  teacher = false,
  sprint = null,
}: {
  teamId: string;
  tasks: BoardTask[];
  members: Member[];
  me?: string | null;
  locked?: boolean;
  teacher?: boolean;
  /** FR-13: the team's open sprint — its tasks get a mark, and the board can show only them */
  sprint?: { id: string; name: string } | null;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [onlySprint, setOnlySprint] = useState(false);
  const [now] = useState(() => Date.now());
  const tasks = sprint && onlySprint ? all.filter((t) => t.sprintId === sprint.id) : all;
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Не получилось");
    });

  return (
    <div>
      {locked || teacher ? null : <NewTask members={members} disabled={pending} onCreate={(input) => run(() => createTaskAction(teamId, input))} />}
      {error ? <p className="mt-2 text-danger" role="alert">{error}</p> : null}
      {sprint ? (
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" className="size-4 accent-[var(--ink-pool)]" checked={onlySprint} onChange={(e) => setOnlySprint(e.target.checked)} />
          Только задачи спринта «{sprint.name}»
        </label>
      ) : null}
      <div className="relative mt-6 grid auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-3">
        {COLUMNS.map(([status, label]) => {
          const col = tasks.filter((t) => t.status === status);
          return (
            <section key={status} aria-label={label} className="flex min-h-48 flex-col gap-2 rounded-[var(--radius-sheet)] bg-paper-deep/70 p-3">
              <h2 className="flex items-center justify-between px-1 font-display text-lg font-bold text-ink">
                {label} <span className="text-sm font-semibold text-ink-soft tnum">{col.length}</span>
              </h2>
              {col.map((t) => (
                <article key={t.id} className="rounded-2xl bg-paper p-3 shadow-sheet">
                  <button type="button" className="text-left" onClick={() => setOpenId(t.id)}>
                    <span className="flex items-center gap-2 text-xs font-semibold text-ink-soft tnum">
                      #{t.number}
                      {sprint && t.sprintId === sprint.id ? <span className="rounded-full bg-ink-pool/10 px-1.5 text-ink-pool">спринт</span> : null}
                      {t.lockedAt ? (
                        <span className="inline-flex items-center gap-1 text-ink-pool">
                          <LockSimple size={14} weight="fill" aria-hidden="true" /> заблокирована
                        </span>
                      ) : null}
                      {t.files ? (
                        <span className="inline-flex items-center gap-0.5">
                          <Paperclip size={14} weight="bold" aria-hidden="true" />
                          <span className="sr-only">файлов: </span>
                          {t.files}
                        </span>
                      ) : null}
                    </span>
                    <span className="block font-semibold leading-snug text-ink">{t.title}</span>
                  </button>
                  <p className="mt-1 text-sm text-ink-soft">
                    {t.assignee ?? "без ответственного"}
                    {t.deadline ? ` · ${deadlineText(t.deadline, t.status, now)}` : ""}
                  </p>
                  {teacher ? null : <label className="mt-2 block text-xs font-semibold text-ink-soft">
                    Статус
                    <select
                      className="field field-sm mt-1"
                      value={t.status}
                      disabled={pending || locked || !!t.lockedAt}
                      onChange={(e) => run(() => moveTaskAction(t.id, e.target.value))}
                    >
                      {COLUMNS.map(([s, l]) => (
                        <option key={s} value={s}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>}
                </article>
              ))}
            </section>
          );
        })}
      </div>
      {openId ? <TaskDialog taskId={openId} members={members} me={me} teamLocked={locked} teacher={teacher} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

function NewTask({ members, disabled, onCreate }: { members: Member[]; disabled: boolean; onCreate: (input: unknown) => void }) {
  const [title, setTitle] = useState("");
  const [today] = useState(() => isoDay(Date.now()));
  return (
    <form
      className="flex flex-col gap-2 rounded-[var(--radius-sheet)] bg-paper p-4 shadow-sheet sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        onCreate({ title, description: "", assigneeId: f.get("assignee") || null, deadline: f.get("deadline") || null });
        // the next task starts clean: no assignee or deadline carried over from this one
        e.currentTarget.reset();
        setTitle("");
      }}
    >
      <label className="flex flex-1 flex-col gap-1 text-sm font-semibold text-ink">
        Новая задача
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Что нужно сделать" maxLength={120} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
        Ответственный
        <select name="assignee" className="field h-[3.25rem]">
          <option value="">—</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nickname}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
        Срок
        <input type="date" name="deadline" min={today} className="field" />
      </label>
      <button type="submit" className="btn-ink" disabled={disabled || title.trim().length < 3}>
        Добавить
      </button>
    </form>
  );
}

type Details = Extract<Awaited<ReturnType<typeof taskDetailsAction>>, { ok: true }>["data"];

const EVENT: Record<string, string> = {
  created: "создал(а) задачу",
  commented: "оставил(а) комментарий",
  assigned: "сменил(а) ответственного",
  edited: "изменил(а) задачу",
  locked: "заблокировал(а) задачу",
  unlocked: "снял(а) блокировку",
};
function describe(ev: Details["events"][number]) {
  const file = ev.meta && typeof ev.meta.file === "string" ? ` «${ev.meta.file}»` : "";
  if (ev.action === "moved") return `перенёс(ла): ${LABEL[ev.from ?? ""]} → ${LABEL[ev.to ?? ""]}`;
  if (ev.action === "attached") return `прикрепил(а) файл${file}`;
  if (ev.action === "detached") return `удалил(а) файл${file}`;
  const sprint = ev.meta && typeof ev.meta.sprint === "number" ? ev.meta.sprint : null;
  if (ev.action === "planned") return `взял(а) в спринт ${sprint ?? ""}`.trim();
  if (ev.action === "unplanned") return ev.meta?.carried ? `завершил(а) спринт ${sprint ?? ""}; задача не успела и вернулась в общий список` : `убрал(а) из спринта ${sprint ?? ""}`.trim();
  return EVENT[ev.action] ?? "изменил(а) задачу";
}

function TaskDialog({ taskId, members, me, teamLocked, teacher, onClose }: { taskId: string; members: Member[]; me: string | null; teamLocked: boolean; teacher: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Details | null>(null);
  const [now] = useState(() => Date.now());
  const [saved, setSaved] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = () => taskDetailsAction(taskId).then((r) => (r.ok ? setData(r.data) : setError(r.error)));
  useEffect(() => {
    ref.current?.showModal();
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  /** Run a change; on success reload the card, otherwise show why not (a lock may have appeared meanwhile). */
  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error);
      done?.();
      await load();
    });

  const t = data?.task;
  const canEdit = !teacher && !teamLocked && !t?.lockedAt;
  return (
    <dialog ref={ref} onClose={onClose} aria-label={t ? `Задача #${t.number}: ${t.title}` : "Задача"} className="m-auto w-[min(44rem,calc(100vw-2rem))] rounded-[var(--radius-sheet)] bg-paper p-0 text-ink shadow-sheet backdrop:bg-ink-pool/40">
      {!t ? (
        <p className="p-6">{error ?? "Загружаем…"}</p>
      ) : (
        <div className="flex max-h-[85dvh] flex-col gap-5 overflow-y-auto p-6">
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm font-semibold text-ink-soft tnum">
              #{t.number} · {LABEL[t.status]}
            </p>
            <button type="button" className="btn-line btn-sm" onClick={() => ref.current?.close()}>
              Закрыть
            </button>
          </div>
          {teacher ? <LockControl kind="task" id={t.id} locked={!!t.lockedAt} reason={t.lockReason} onChange={() => void load()} /> : null}
          {!teacher && teamLocked ? <LockNotice>Преподаватель заблокировал изменения в команде.</LockNotice> : null}
          {!teacher && !teamLocked && t.lockedAt ? <LockNotice reason={t.lockReason}>Преподаватель заблокировал эту задачу.</LockNotice> : null}
          {error ? (
            <p className="text-danger" role="alert">
              {error}
            </p>
          ) : null}

          {canEdit ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                act(() => updateTaskAction(taskId, { title: f.get("title"), description: f.get("description"), assigneeId: f.get("assignee") || null, deadline: f.get("deadline") || null }), () => setSaved(true));
              }}
            >
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Название
                <input name="title" className="field" defaultValue={t.title} required minLength={3} maxLength={120} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Описание
                <textarea name="description" className="field field-area" defaultValue={t.description} maxLength={4000} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Ответственный
                  <select name="assignee" className="field" defaultValue={t.assigneeId ?? ""}>
                    <option value="">—</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nickname}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Срок
                  <input type="date" name="deadline" className="field" defaultValue={t.deadline ? new Date(t.deadline).toISOString().slice(0, 10) : ""} />
                </label>
              </div>
              <div className="flex items-center gap-3">
                <button type="submit" className="btn-ink" disabled={pending} onClick={() => setSaved(false)}>
                  Сохранить
                </button>
                {saved && !pending ? (
                  <span role="status" className="text-sm font-semibold text-ok">
                    Сохранено
                  </span>
                ) : null}
              </div>
            </form>
          ) : (
            <div>
              <h2 className="font-display text-2xl font-bold text-ink-pool">{t.title}</h2>
              <p className="mt-1 text-ink-soft">
                {members.find((m) => m.id === t.assigneeId)?.nickname ?? "без ответственного"}
                {t.deadline ? ` · ${deadlineText(t.deadline, t.status, now)}` : ""}
              </p>
              {t.description ? <p className="mt-3 whitespace-pre-line">{t.description}</p> : null}
            </div>
          )}

          <section aria-label="Файлы">
            <h3 className="font-display text-xl font-bold text-ink-pool">Файлы</h3>
            {data.files.length ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {data.files.map((f) => (
                  <li key={f.id} className="max-w-full">
                    <FileChip file={f} disabled={pending} onRemove={canEdit && f.uploaderId === me ? () => confirm(`Удалить файл «${f.name}»?`) && act(() => removeFileAction(f.id)) : undefined} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-ink-soft">Пока нет.</p>
            )}
            {canEdit ? (
              <div className="mt-3">
                <FilePicker label={pending ? "Секунду…" : "Прикрепить файл"} disabled={pending} onPick={(f) => act(() => uploadFile(f, { taskId }))} />
              </div>
            ) : null}
          </section>

          <section>
            <h3 className="font-display text-xl font-bold text-ink-pool">Комментарии</h3>
            {data.comments.length === 0 && !canEdit ? <p className="mt-1 text-ink-soft">Пока нет.</p> : null}
            <ul className="mt-2 flex flex-col gap-2">
              {data.comments.map((c) => (
                <li key={c.id} className="rounded-2xl bg-paper-deep/70 px-3 py-2">
                  <p className="text-sm text-ink-soft">
                    <b className="text-ink">{c.author}</b> · {dtt.format(new Date(c.at))}
                  </p>
                  <p className="text-ink">{c.body}</p>
                </li>
              ))}
            </ul>
            {canEdit ? (
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    () => commentAction(taskId, comment),
                    () => setComment(""),
                  );
                }}
              >
                <label className="sr-only" htmlFor="task-comment">
                  Комментарий
                </label>
                <input id="task-comment" className="field" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Комментарий" maxLength={2000} />
                <button type="submit" className="btn-line shrink-0" disabled={pending || !comment.trim()}>
                  Отправить
                </button>
              </form>
            ) : null}
          </section>

          <section>
            <h3 className="font-display text-xl font-bold text-ink-pool">История</h3>
            <ol className="mt-2 flex flex-col gap-1 text-sm">
              {data.events.map((ev) => (
                <li key={ev.id} className="text-ink">
                  <span className="text-ink-soft tnum">{dtt.format(new Date(ev.at))}</span> · <b>{ev.actor ?? "система"}</b> {describe(ev)}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </dialog>
  );
}
