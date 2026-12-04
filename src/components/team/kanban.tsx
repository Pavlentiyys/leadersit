"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { commentAction, createTaskAction, moveTaskAction, taskDetailsAction, updateTaskAction } from "@/actions/team";

export type BoardTask = { id: string; number: number; title: string; description: string; status: string; deadline: string | null; assigneeId: string | null; assignee: string | null };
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
const dtt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

export function Kanban({ teamId, tasks, members }: { teamId: string; tasks: BoardTask[]; members: Member[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Не получилось");
    });

  return (
    <div>
      <NewTask members={members} disabled={pending} onCreate={(input) => run(() => createTaskAction(teamId, input))} />
      {error ? <p className="mt-2 text-danger" role="alert">{error}</p> : null}
      <div className="mt-6 grid auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-3">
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
                    <span className="text-xs font-semibold text-ink-soft tnum">#{t.number}</span>
                    <span className="block font-semibold leading-snug text-ink">{t.title}</span>
                  </button>
                  <p className="mt-1 text-sm text-ink-soft">
                    {t.assignee ?? "без ответственного"}
                    {t.deadline ? ` · до ${dt.format(new Date(t.deadline))}` : ""}
                  </p>
                  <label className="mt-2 block text-xs font-semibold text-ink-soft">
                    Статус
                    <select
                      className="field mt-1 h-9 px-2 text-sm"
                      value={t.status}
                      disabled={pending}
                      onChange={(e) => run(() => moveTaskAction(t.id, e.target.value))}
                    >
                      {COLUMNS.map(([s, l]) => (
                        <option key={s} value={s}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                </article>
              ))}
            </section>
          );
        })}
      </div>
      {openId ? <TaskDialog taskId={openId} members={members} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

function NewTask({ members, disabled, onCreate }: { members: Member[]; disabled: boolean; onCreate: (input: unknown) => void }) {
  const [title, setTitle] = useState("");
  return (
    <form
      className="flex flex-col gap-2 rounded-[var(--radius-sheet)] bg-paper p-4 shadow-sheet sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        onCreate({ title, description: "", assigneeId: f.get("assignee") || null, deadline: f.get("deadline") || null });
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
        <input type="date" name="deadline" className="field" />
      </label>
      <button type="submit" className="btn-ink" disabled={disabled || title.trim().length < 3}>
        Добавить
      </button>
    </form>
  );
}

type Details = Extract<Awaited<ReturnType<typeof taskDetailsAction>>, { ok: true }>["data"];

function TaskDialog({ taskId, members, onClose }: { taskId: string; members: Member[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Details | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = () => taskDetailsAction(taskId).then((r) => (r.ok ? setData(r.data) : setError(r.error)));
  useEffect(() => {
    ref.current?.showModal();
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  const t = data?.task;
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(44rem,calc(100vw-2rem))] rounded-[var(--radius-sheet)] bg-paper p-0 text-ink shadow-sheet backdrop:bg-ink-pool/40">
      {!t ? (
        <p className="p-6">{error ?? "Загружаем…"}</p>
      ) : (
        <div className="flex max-h-[85dvh] flex-col gap-5 overflow-y-auto p-6">
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm font-semibold text-ink-soft tnum">
              #{t.number} · {LABEL[t.status]}
            </p>
            <button type="button" className="btn-line h-10 px-4" onClick={() => ref.current?.close()}>
              Закрыть
            </button>
          </div>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              start(async () => {
                const r = await updateTaskAction(taskId, { title: f.get("title"), description: f.get("description"), assigneeId: f.get("assignee") || null, deadline: f.get("deadline") || null });
                if (!r.ok) setError(r.error);
                else void load();
              });
            }}
          >
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Название
              <input name="title" className="field" defaultValue={t.title} required minLength={3} maxLength={120} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Описание
              <textarea name="description" className="field h-28 py-2" defaultValue={t.description} maxLength={4000} />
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
            <button type="submit" className="btn-ink self-start" disabled={pending}>
              Сохранить
            </button>
            {error ? <p className="text-danger" role="alert">{error}</p> : null}
          </form>

          <section>
            <h3 className="font-display text-xl font-bold text-ink-pool">Комментарии</h3>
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
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  const r = await commentAction(taskId, comment);
                  if (r.ok) {
                    setComment("");
                    void load();
                  } else setError(r.error);
                });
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
          </section>

          <section>
            <h3 className="font-display text-xl font-bold text-ink-pool">История</h3>
            <ol className="mt-2 flex flex-col gap-1 text-sm">
              {data.events.map((ev) => (
                <li key={ev.id} className="text-ink">
                  <span className="text-ink-soft tnum">{dtt.format(new Date(ev.at))}</span> · <b>{ev.actor ?? "система"}</b>{" "}
                  {ev.action === "moved" ? `перенёс(ла): ${LABEL[ev.from ?? ""]} → ${LABEL[ev.to ?? ""]}` : ev.action === "created" ? "создал(а) задачу" : ev.action === "commented" ? "оставил(а) комментарий" : ev.action === "assigned" ? "сменил(а) ответственного" : "изменил(а) задачу"}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </dialog>
  );
}
