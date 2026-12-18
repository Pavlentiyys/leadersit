"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { joinByInviteAction, resetInviteAction } from "@/actions/team";
import { useHydrated } from "@/lib/use-hydrated";

/**
 * The leader's invite link: copy it, send it through the phone's share sheet, or reset it so old
 * copies stop working. A classmate who opens it joins at once — the leader already said yes.
 */
export function InviteLink({ token, full, locked }: { token: string; full: boolean; locked: boolean }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const path = `/team/join/${token}`;
  // the origin is only known in the browser; the server HTML shows the path
  const url = hydrated ? `${window.location.origin}${path}` : path;
  const canShare = hydrated && typeof navigator.share === "function";

  async function copy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Не удалось скопировать — выдели ссылку и скопируй вручную");
    }
  }

  async function share() {
    try {
      await navigator.share({ title: "Приглашение в команду", text: "Вступай в нашу команду в CatHead", url });
    } catch {
      // the student closed the share sheet: nothing to report
    }
  }

  function reset() {
    if (!confirm("Сбросить ссылку? Старая перестанет работать, новую нужно будет отправить заново.")) return;
    start(async () => {
      setError(null);
      const r = await resetInviteAction();
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  return (
    <section aria-labelledby="invite-title" className="mt-8 rounded-[var(--radius-sheet)] bg-paper p-4 shadow-sheet">
      <h2 id="invite-title" className="font-display text-2xl font-bold text-ink-pool">
        Ссылка-приглашение
      </h2>
      <p className="mt-1 text-sm text-ink-soft">Отправь её одногруппникам: кто откроет, сразу вступит в команду, без заявки.</p>
      {locked ? (
        <p className="mt-2 text-sm font-semibold text-ink">Пока преподаватель заблокировал состав, по ссылке вступить нельзя.</p>
      ) : full ? (
        <p className="mt-2 text-sm font-semibold text-ink">В команде уже 5 человек — по ссылке никто не вступит.</p>
      ) : null}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <span className="field-wrap min-w-0 flex-1">
          <input className="field" readOnly value={url} aria-label="Ссылка-приглашение" onFocus={(e) => e.currentTarget.select()} />
          <span className="field-ring" aria-hidden="true" />
        </span>
        <button type="button" className="btn-ink shrink-0" disabled={!hydrated} onClick={copy}>
          <span aria-live="polite">{copied ? "Скопировано" : "Скопировать"}</span>
        </button>
        {canShare ? (
          <button type="button" className="btn-line shrink-0" onClick={share}>
            Отправить
          </button>
        ) : null}
      </div>
      <button type="button" className="mt-3 text-sm font-semibold text-ink-pool underline" disabled={pending || !hydrated} onClick={reset}>
        Сбросить ссылку
      </button>
      {error ? (
        <p className="mt-2 text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

/** The «Вступить» button on /team/join/<token>. */
export function JoinByInviteButton({ token, teamName }: { token: string; teamName: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mt-6">
      <button
        type="button"
        className="btn-ink"
        disabled={pending || !hydrated}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await joinByInviteAction(token);
            if (!r.ok) setError(r.error);
            else router.push("/team");
          })
        }
      >
        Вступить в «{teamName}»
      </button>
      {error ? (
        <p className="mt-3 text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
