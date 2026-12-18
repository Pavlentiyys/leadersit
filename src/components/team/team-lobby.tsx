"use client";
import { useState, useTransition } from "react";
import { createTeamAction, joinTeamAction, withdrawRequestAction } from "@/actions/team";
import { RingTeam } from "@/components/brand";

type LobbyTeam = { id: string; name: string; members: number; status: string; requested: boolean; locked: boolean };

export function TeamLobby({ teams, threshold }: { teams: LobbyTeam[]; threshold: number }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Не получилось");
    });

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section>
        <h1 className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Своя команда</h1>
        <p className="mt-3 max-w-xl text-lg leading-relaxed text-ink">
          С девятой недели вы работаете командами по 3–5 человек. Команда начнёт работу, когда в ней будет минимум трое и средний рейтинг участников — не ниже {threshold}.
        </p>
        <form
          className="mt-8 flex max-w-lg flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            act(() => createTeamAction(name));
          }}
        >
          <label htmlFor="team-name" className="text-sm font-semibold text-ink">
            Название новой команды
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <span className="field-wrap flex-1">
              <input id="team-name" className="field" placeholder="Например, Котострой" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-describedby="team-name-hint" />
              <span className="field-ring" aria-hidden="true" />
            </span>
            <button type="submit" className="btn-ink shrink-0" disabled={pending || name.trim().length < 2}>
              Создать и стать лидером
            </button>
          </div>
          <p id="team-name-hint" className="text-sm text-ink-soft">
            От 2 до 40 символов. Название увидит вся группа.
          </p>
        </form>
        {error ? <p className="mt-3 text-danger" role="alert">{error}</p> : null}
      </section>
      <section>
        <h2 className="font-display text-2xl font-bold text-ink-pool">Команды твоей группы</h2>
        {teams.length === 0 ? (
          <p className="mt-4 text-ink-soft">Пока никто не создал команду. Стань первым.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {teams.map((t) => (
              <li key={t.id} className="flex items-center gap-4 rounded-[var(--radius-sheet)] bg-paper p-4 shadow-sheet">
                <RingTeam size={34} className="shrink-0 text-coral" />
                <div className="flex-1">
                  <p className="font-display text-xl font-bold text-ink">{t.name}</p>
                  <p className="text-sm text-ink-soft">
                    {t.members} из 5 · {t.status === "active" ? "работает" : t.status === "forming" ? "собирается" : "требует корректировки"}
                  </p>
                </div>
                {t.requested ? (
                  <span className="flex flex-col items-end gap-1 text-right">
                    <span className="text-sm font-semibold text-ink-soft">Заявка отправлена</span>
                    <button type="button" className="text-sm font-semibold text-ink-pool underline" disabled={pending} onClick={() => act(() => withdrawRequestAction(t.id))}>
                      Отозвать
                    </button>
                  </span>
                ) : (
                  <button type="button" className="btn-line h-11 px-4" disabled={pending || t.members >= 5 || t.locked} onClick={() => act(() => joinTeamAction(t.id))}>
                    {t.members >= 5 ? "Мест нет" : t.locked ? "Состав закрыт" : t.members === 0 ? "Стать лидером" : "Подать заявку"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
