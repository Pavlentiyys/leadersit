"use client";
import { useState, useTransition } from "react";
import { closeRoundAction, openRoundAction } from "@/actions/teacher";

/** FR-12: the rules the teacher sets for a new round. */
export function OpenRoundForm({ groupId }: { groupId: string }) {
  const [scope, setScope] = useState<"team" | "group">("team");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex max-w-3xl flex-col gap-5 rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          setError(null);
          const r = await openRoundAction(groupId, {
            title: String(f.get("title")),
            scope,
            perStudent: Number(f.get("perStudent") ?? 2),
            anonymous: f.get("anonymous") === "on",
            bonusPoints: Number(f.get("bonus") || 0),
            deadline: String(f.get("deadline") ?? "") || null,
          });
          if (!r.ok) setError(r.error);
        });
      }}
    >
      <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
        Название
        <input name="title" className="field field-sm" required minLength={3} maxLength={80} placeholder="Например: итоги первого спринта" />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold text-ink">Кто кого оценивает</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(
            [
              ["team", "Внутри команд", "Каждый пишет отзыв о каждом участнике своей команды"],
              ["group", "Внутри группы", "Каждому достаются случайные однокурсники, всем поровну"],
            ] as const
          ).map(([value, title, text]) => (
            <label key={value} className="flex cursor-pointer gap-3 rounded-2xl border-[1.5px] border-ink-pool/20 p-3 has-checked:border-ink-pool has-checked:bg-bath">
              <input type="radio" name="scope" value={value} checked={scope === value} onChange={() => setScope(value)} className="mt-1 size-4 shrink-0 accent-[var(--ink-pool)]" />
              <span>
                <span className="block font-semibold text-ink">{title}</span>
                <span className="text-sm text-ink-soft">{text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-4">
        {scope === "group" ? (
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            Отзывов на студента
            <input type="number" name="perStudent" className="field field-sm" min={1} max={5} defaultValue={2} />
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          Срок сдачи (МСК), необязательно
          <input type="datetime-local" name="deadline" className="field field-sm" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
          Баллы за все сданные отзывы
          <input type="number" name="bonus" className="field field-sm" min={0} max={10} defaultValue={0} aria-describedby="bonus-hint" />
        </label>
      </div>
      <p id="bonus-hint" className="-mt-3 text-sm text-ink-soft">
        0 — отзывы не влияют на рейтинг. Сами оценки его не меняют никогда: баллы за них начисляете вы.
      </p>
      <label className="flex items-start gap-3 text-ink">
        <input type="checkbox" name="anonymous" defaultChecked className="mt-1 size-4 shrink-0 accent-[var(--ink-pool)]" />
        <span>
          Скрыть авторов от студентов <span className="block text-sm text-ink-soft">Вы видите авторов всегда.</span>
        </span>
      </label>
      {error ? (
        <p className="text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn-ink self-start" disabled={pending}>
        Начать peer-review
      </button>
    </form>
  );
}

export function CloseRoundButton({ roundId, missing }: { roundId: string; missing: number }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn-ink btn-sm"
        disabled={pending}
        onClick={() => {
          const warning = missing ? `Не сдано отзывов: ${missing}. ` : "";
          if (confirm(`${warning}Завершить раунд? Студенты увидят отзывы о себе, изменить их будет нельзя.`))
            start(async () => {
              const r = await closeRoundAction(roundId);
              setError(r.ok ? null : r.error);
            });
        }}
      >
        Завершить и показать результаты
      </button>
      {error ? (
        <p className="mt-2 text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
