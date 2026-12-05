"use client";
import { useState, useTransition } from "react";
import {
  assignTeacherAction,
  createGroupAction,
  createTeacherAction,
  publishFromSourceAction,
  renameGroupAction,
  resendInviteAction,
  setThresholdAction,
  unassignTeacherAction,
} from "@/actions/admin";

type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string };
type Msg = { ok: boolean; text: string } | null;

function useAct() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  function act<T>(fn: () => Promise<Result<T>>, okText?: (data: T) => string | null, onOk?: (data: T) => void) {
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (r.ok) {
        const t = okText?.(r.data) ?? null;
        setMsg(t ? { ok: true, text: t } : null);
        onOk?.(r.data);
      } else setMsg({ ok: false, text: r.error });
    });
  }
  return { pending, msg, act };
}

function Status({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className={`mt-2 text-sm font-semibold ${msg.ok ? "text-ok" : "text-danger"}`} role={msg.ok ? "status" : "alert"}>
      {msg.text}
    </p>
  );
}

const label = "flex flex-col gap-1 text-sm font-semibold text-ink";

/* ───────── groups ───────── */

export type GroupRow = { id: string; name: string; students: number; teachers: { id: string; name: string }[] };

export function CreateGroupForm() {
  const { pending, msg, act } = useAct();
  const [name, setName] = useState("");
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => createGroupAction(name), () => `Группа «${name.trim()}» создана`, () => setName(""));
      }}
    >
      <label className={`${label} min-w-0 flex-1 sm:max-w-sm`}>
        Название новой группы
        <input className="field h-11" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Например, ИТ-21" required />
      </label>
      <button type="submit" className="btn-ink h-11" disabled={pending || name.trim().length < 2}>
        Создать группу
      </button>
      <div className="basis-full">
        <Status msg={msg} />
      </div>
    </form>
  );
}

export function GroupRowView({ group }: { group: GroupRow }) {
  const { pending, msg, act } = useAct();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group.name);
  return (
    <li className="rounded-2xl bg-paper px-4 py-3 shadow-sheet">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {editing ? (
          <form
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              act(() => renameGroupAction(group.id, name), () => "Название сохранено", () => setEditing(false));
            }}
          >
            <label className="sr-only" htmlFor={`gn-${group.id}`}>
              Новое название группы {group.name}
            </label>
            <input id={`gn-${group.id}`} className="field h-10 min-w-0 flex-1 sm:max-w-xs" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
            <button type="submit" className="btn-ink h-10 px-4" disabled={pending}>
              Сохранить
            </button>
            <button
              type="button"
              className="btn-line h-10 px-4"
              onClick={() => {
                setEditing(false);
                setName(group.name);
              }}
            >
              Отмена
            </button>
          </form>
        ) : (
          <>
            <span className="min-w-0 flex-1 font-display text-xl font-bold text-ink">{group.name}</span>
            <button type="button" className="btn-line h-9 px-3 text-sm" aria-label={`Переименовать группу ${group.name}`} onClick={() => setEditing(true)}>
              Переименовать
            </button>
          </>
        )}
      </div>
      <p className="mt-1 text-sm text-ink-soft">
        <span className="tnum">{group.students}</span> {plural(group.students, "студент", "студента", "студентов")} ·{" "}
        {group.teachers.length ? `преподаватели: ${group.teachers.map((t) => t.name).join(", ")}` : <span className="font-semibold text-danger">нет преподавателя</span>}
      </p>
      <Status msg={msg} />
    </li>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/* ───────── teachers ───────── */

export type TeacherRow = { id: string; name: string; email: string; groupIds: string[]; signedIn: boolean };

export function CreateTeacherForm() {
  const { pending, msg, act } = useAct();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  return (
    <form
      className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        act(
          () => createTeacherAction(name, email),
          (d) => (d.emailSent ? `Аккаунт создан. Письмо для установки пароля отправлено на ${d.email}.` : `Аккаунт создан, но письмо не ушло — отправьте приглашение ещё раз.`),
          () => {
            setName("");
            setEmail("");
          },
        );
      }}
    >
      <label className={label}>
        Имя и фамилия
        <input className="field h-11" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" required />
      </label>
      <label className={label}>
        Почта
        <input className="field h-11" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="off" required />
      </label>
      <button type="submit" className="btn-ink h-11" disabled={pending}>
        Создать и пригласить
      </button>
      <div className="sm:col-span-3">
        <Status msg={msg} />
      </div>
    </form>
  );
}

export function TeacherRowView({ teacher, groups }: { teacher: TeacherRow; groups: { id: string; name: string }[] }) {
  const { pending, msg, act } = useAct();
  const free = groups.filter((g) => !teacher.groupIds.includes(g.id));
  const [pick, setPick] = useState("");
  const assigned = groups.filter((g) => teacher.groupIds.includes(g.id));
  return (
    <li className="rounded-2xl bg-paper px-4 py-3 shadow-sheet">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-display text-xl font-bold text-ink">{teacher.name}</span>
        <span className="min-w-0 text-sm break-all text-ink-soft">{teacher.email}</span>
        <span className="ml-auto text-sm">
          {teacher.signedIn ? (
            <span className="text-ok">входил(а) в систему</span>
          ) : (
            <span className="flex flex-wrap items-center gap-2 text-ink-soft">
              ещё не задал(а) пароль
              <button
                type="button"
                className="font-semibold text-ink-pool underline"
                disabled={pending}
                aria-label={`Отправить приглашение ещё раз: ${teacher.name}`}
                onClick={() => act(() => resendInviteAction(teacher.id), (d) => (d.emailSent ? "Письмо отправлено ещё раз" : "Письмо не ушло — проверьте почтовый сервер"))}
              >
                Отправить ещё раз
              </button>
            </span>
          )}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {assigned.length === 0 ? <span className="text-sm text-ink-soft">Не закреплён(а) ни за одной группой.</span> : null}
        {assigned.map((g) => (
          <span key={g.id} className="inline-flex h-9 items-center gap-1 rounded-full border border-ink-pool/20 pr-1 pl-3 text-sm font-semibold text-ink">
            {g.name}
            <button
              type="button"
              className="grid size-7 place-items-center rounded-full text-ink-soft hover:bg-paper-deep hover:text-danger"
              aria-label={`Открепить ${teacher.name} от группы ${g.name}`}
              disabled={pending}
              onClick={() => act(() => unassignTeacherAction(teacher.id, g.id), () => `Откреплён(а) от «${g.name}»`)}
            >
              <span aria-hidden="true">×</span>
            </button>
          </span>
        ))}
        {free.length ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (pick) act(() => assignTeacherAction(teacher.id, pick), () => `Закреплён(а) за «${groups.find((g) => g.id === pick)?.name}»`, () => setPick(""));
            }}
          >
            <label className="sr-only" htmlFor={`as-${teacher.id}`}>
              Группа для {teacher.name}
            </label>
            <span className="block w-56 max-w-full">
            <select id={`as-${teacher.id}`} className="field text-base" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Выберите группу…</option>
              {free.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            </span>
            <button type="submit" className="btn-line h-9 px-3 text-sm" disabled={pending || !pick} aria-label={`Закрепить ${teacher.name} за группой`}>
              Закрепить
            </button>
          </form>
        ) : null}
      </div>
      <Status msg={msg} />
    </li>
  );
}

/* ───────── modules ───────── */

export function PublishButton() {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<Result<{ slug: string; title: string; versionNo: number; changed: boolean }[]> | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn-ink h-11"
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() =>
          start(async () => {
            setRes(null);
            setRes(await publishFromSourceAction());
          })
        }
      >
        {pending ? "Публикуем…" : "Опубликовать из исходников"}
      </button>
      {res ? (
        res.ok ? (
          <ul className="mt-3 flex flex-col gap-1 text-sm" role="status" aria-label="Результат публикации">
            {res.data.map((r) => (
              <li key={r.slug} className={r.changed ? "font-semibold text-ok" : "text-ink-soft"}>
                {r.title}: {r.changed ? `опубликована версия ${r.versionNo}` : `без изменений, остаётся версия ${r.versionNo}`}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm font-semibold text-danger" role="alert">
            {res.error}
          </p>
        )
      ) : null}
    </div>
  );
}

/* ───────── settings ───────── */

export function ThresholdForm({ value }: { value: number }) {
  const { pending, msg, act } = useAct();
  const [v, setV] = useState(String(value));
  return (
    <form
      className="flex flex-wrap items-center gap-x-2 gap-y-1"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => setThresholdAction(v.trim() === "" ? Number.NaN : Number(v)), (d) => (d.changed ? `Порог теперь ${d.value}` : "Значение не изменилось"));
      }}
    >
      <label htmlFor="team-threshold" className="basis-full text-sm font-semibold text-ink">
        Порог среднего рейтинга команды (0–100)
      </label>
      <span className="block w-36">
        <input id="team-threshold" className="field tnum" type="number" min={0} max={100} step={1} value={v} onChange={(e) => setV(e.target.value)} required />
      </span>
      <button type="submit" className="btn-ink h-11" disabled={pending}>
        Сохранить порог
      </button>
      <div className="basis-full">
        <Status msg={msg} />
      </div>
    </form>
  );
}
