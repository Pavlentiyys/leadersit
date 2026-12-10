"use client";
import { LockSimple, LockSimpleOpen } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { lockTaskAction, lockTeamAction } from "@/actions/teacher";

/** FR-14: the teacher's switch for a whole team or one task. `onChange` runs after the server agreed. */
export function LockControl({ kind, id, locked, reason, onChange }: { kind: "team" | "task"; id: string; locked: boolean; reason: string | null; onChange?: () => void }) {
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fieldId = `lock-${kind}-${id}`;
  const what = kind === "team" ? "доску и состав" : "задачу";

  const set = (on: boolean) =>
    start(async () => {
      setError(null);
      const r = await (kind === "team" ? lockTeamAction : lockTaskAction)(id, on, text);
      if (!r.ok) return setError(r.error);
      setText("");
      onChange?.();
    });

  return (
    <div className="rounded-[var(--radius-sheet)] bg-bath p-4">
      {locked ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-ink">
            <LockSimple size={20} weight="fill" className="shrink-0 text-ink-pool" aria-hidden="true" />
            <span>
              <b>{kind === "team" ? "Доска и состав заблокированы." : "Задача заблокирована."}</b> Студенты видят, но не меняют{reason ? ` · ${reason}` : ""}
            </span>
          </p>
          <button type="button" className="btn-line btn-sm" disabled={pending} onClick={() => set(false)}>
            <LockSimpleOpen size={18} weight="bold" aria-hidden="true" /> Разблокировать
          </button>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            set(true);
          }}
        >
          <label htmlFor={fieldId} className="flex min-w-52 flex-1 flex-col gap-1 text-sm font-semibold text-ink">
            Причина, необязательно
            <input id={fieldId} className="field field-sm" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Например: идёт проверка" />
          </label>
          <button type="submit" className="btn-line btn-sm" disabled={pending}>
            <LockSimple size={18} weight="bold" aria-hidden="true" /> Заблокировать {what}
          </button>
        </form>
      )}
      {error ? (
        <p className="mt-2 text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
