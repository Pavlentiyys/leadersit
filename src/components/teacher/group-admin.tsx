"use client";
import { useState, useTransition } from "react";
import { createInviteAction, revokeInviteAction, setScheduleAction } from "@/actions/teacher";

type Invite = { id: string; code: string; uses: number; maxUses: number; expiresAt: string | null; revokedAt: string | null };
type Slot = { id: string; order: number; title: string; opensAt: string | null; deadlineAt: string | null };

const msk = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString().slice(0, 16) : "");
const fmt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

function useAct() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Не получилось");
    });
  return { pending, error, act };
}

export function InvitesPanel({ groupId, invites, origin }: { groupId: string; invites: Invite[]; origin: string }) {
  const { pending, error, act } = useAct();
  const [maxUses, setMaxUses] = useState("40");
  const [expires, setExpires] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [now] = useState(() => Date.now()); // fixed at mount: expiry is judged against the page load
  const isDead = (i: Invite) => !!i.revokedAt || i.uses >= i.maxUses || (!!i.expiresAt && new Date(i.expiresAt).getTime() < now);
  const live = invites.filter((i) => !isDead(i));
  const dead = invites.filter(isDead);
  const [showAll, setShowAll] = useState(false);
  const FEW = 3; // the newest codes; the rest stay in the page (hidden) until asked for
  return (
    <div>
      <h3 className="font-display text-2xl font-bold text-ink-pool">Коды приглашения</h3>
      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => createInviteAction(groupId, Number(maxUses), expires || null));
        }}
      >
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          Использований
          <input type="number" min={1} max={500} className="field h-10 w-28" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          Действует до (МСК), необязательно
          <input type="datetime-local" className="field h-10" value={expires} onChange={(e) => setExpires(e.target.value)} />
        </label>
        <button type="submit" className="btn-ink h-10" disabled={pending}>
          Создать код
        </button>
      </form>
      {error ? <p className="mt-2 text-danger" role="alert">{error}</p> : null}
      {live.length === 0 ? <p className="mt-4 text-ink-soft">Действующих кодов нет — создай новый.</p> : null}
      <ul className="mt-4 flex flex-col gap-2">
        {live.map((i, n) => (
          <li key={i.id} hidden={!showAll && n >= FEW} className="flex flex-wrap items-center gap-3 rounded-2xl bg-paper px-4 py-3 shadow-sheet">
            <code className="font-display text-xl font-bold tracking-[0.06em] text-ink">{i.code}</code>
            <InviteMeta invite={i} />
            <span className="ml-auto flex gap-2">
              <button
                type="button"
                className="btn-line h-9 px-3 text-sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(`${origin}/register?code=${i.code}`);
                  setCopied(i.id);
                }}
              >
                {copied === i.id ? "Скопировано" : "Скопировать ссылку"}
              </button>
              <button type="button" className="h-9 px-3 text-sm font-semibold text-danger underline" disabled={pending} onClick={() => act(() => revokeInviteAction(i.id))}>
                Отозвать
              </button>
            </span>
          </li>
        ))}
      </ul>
      {live.length > FEW ? (
        <button type="button" className="mt-3 text-sm font-semibold text-ink-pool underline decoration-ink-pool/30 underline-offset-4" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Свернуть" : `Показать все действующие (${live.length})`}
        </button>
      ) : null}
      {/* used up, expired and revoked codes only matter as history: folded away so the group stays short */}
      {dead.length > 0 ? (
        <details className="mt-3 group/dead">
          <summary className="cursor-pointer text-sm font-semibold text-ink-soft underline decoration-ink/30 underline-offset-4 hover:text-ink">
            Неактивные коды ({dead.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {dead.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-paper/70 px-4 py-2 opacity-70">
                <code className="font-display text-lg font-bold tracking-[0.06em] text-ink">{i.code}</code>
                <InviteMeta invite={i} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function InviteMeta({ invite: i }: { invite: Invite }) {
  return (
    <span className="text-sm text-ink-soft tnum">
      {i.uses}/{i.maxUses}
      {i.expiresAt ? ` · до ${fmt.format(new Date(i.expiresAt))}` : ""}
      {i.revokedAt ? " · отозван" : ""}
    </span>
  );
}

export function SchedulePanel({ groupId, slots }: { groupId: string; slots: Slot[] }) {
  const { pending, error, act } = useAct();
  return (
    <div>
      <h3 className="font-display text-2xl font-bold text-ink-pool">Расписание модулей</h3>
      <p className="mt-1 text-sm text-ink-soft">Время московское. Без даты модуль открывается сразу после предыдущего. После дедлайна попытки — только тренировочные.</p>
      <ul className="mt-3 flex flex-col gap-2">
        {slots.map((s) => (
          <li key={s.id}>
            <form
              className="flex flex-wrap items-end gap-2 rounded-2xl bg-paper px-4 py-3 shadow-sheet"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                act(() => setScheduleAction(groupId, s.id, (f.get("opens") as string) || null, (f.get("deadline") as string) || null));
              }}
            >
              <span className="min-w-48 flex-1 font-semibold text-ink">
                <span className="text-coral tnum">{s.order}.</span> {s.title}
              </span>
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                Открыть
                <input type="datetime-local" name="opens" className="field h-10" defaultValue={msk(s.opensAt)} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                Дедлайн
                <input type="datetime-local" name="deadline" className="field h-10" defaultValue={msk(s.deadlineAt)} />
              </label>
              <button type="submit" className="btn-line h-10 px-4" disabled={pending}>
                Сохранить
              </button>
            </form>
          </li>
        ))}
      </ul>
      {error ? <p className="mt-2 text-danger" role="alert">{error}</p> : null}
    </div>
  );
}
