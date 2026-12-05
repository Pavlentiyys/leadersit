"use client";
import { CheckCircle, XCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { answerWidgetAction } from "@/actions/attempt";
import type { TheoryBlockDTO } from "@/domain/dto";
import type { WidgetAnswer, WidgetFeedback } from "@/domain/widgets";
import { play } from "@/lib/sound";

type Widget = Extract<TheoryBlockDTO, { type: "widget" }>;
type Card = { id: string; name: string; dossier: string };
type Fragment = { id: string; slot: string; text: string };
type Item = { id: string; text: string };

const SLOT_LABEL: Record<string, string> = { situation: "Ситуация", behavior: "Поведение", impact: "Влияние" };
const QUADRANT_LABEL: Record<string, string> = {
  "radical-candor": "Радикальная откровенность",
  "ruinous-empathy": "Разрушительная эмпатия",
  "obnoxious-aggression": "Агрессивная прямота",
  "manipulative-insincerity": "Манипулятивная неискренность",
};

function Choice({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={() => {
        play("choice");
        onClick();
      }}
      className={`press rounded-full border-[1.5px] px-3 py-1.5 text-sm font-semibold transition-colors ${
        active ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/25 text-ink hover:border-ink-pool/60"
      } disabled:cursor-default`}
    >
      {children}
    </button>
  );
}

export function WidgetBlock({ block, attemptId }: { block: Widget; attemptId: string }) {
  const [feedback, setFeedback] = useState<WidgetFeedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cfg = block.publicConfig as Record<string, unknown>;

  const [compass, setCompass] = useState<Record<string, { level?: string; style?: string }>>({});
  const [sbi, setSbi] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<Record<string, string>>({});

  const done = !!feedback;
  const note = (id: string) => feedback?.items.find((i) => i.id === id);

  let body: React.ReactNode = null;
  let answer: WidgetAnswer | null = null;

  if (block.kind === "situational-compass") {
    const cards = cfg.cards as Card[];
    const levels = cfg.levels as string[];
    const styles = cfg.styles as string[];
    const complete = cards.every((c) => compass[c.id]?.level && compass[c.id]?.style);
    if (complete) answer = { kind: "situational-compass", cards: Object.fromEntries(cards.map((c) => [c.id, { level: compass[c.id].level!, style: compass[c.id].style! }])) };
    body = (
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <div key={c.id} className="rounded-2xl border-[1.5px] border-ink-pool/15 bg-white/60 p-4">
            <p className="font-display text-lg font-bold text-ink">{c.name}</p>
            <p className="mt-1 text-[0.95rem] leading-snug text-ink-soft">{c.dossier}</p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Уровень развития: ${c.name}`}>
              <span className="mr-1 text-sm text-ink-soft">Уровень</span>
              {levels.map((l) => (
                <Choice key={l} disabled={done} active={compass[c.id]?.level === l} onClick={() => setCompass((s) => ({ ...s, [c.id]: { ...s[c.id], level: l } }))}>
                  {l}
                </Choice>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Стиль: ${c.name}`}>
              <span className="mr-1 text-sm text-ink-soft">Стиль</span>
              {styles.map((st) => (
                <Choice key={st} disabled={done} active={compass[c.id]?.style === st} onClick={() => setCompass((s) => ({ ...s, [c.id]: { ...s[c.id], style: st } }))}>
                  {st}
                </Choice>
              ))}
            </div>
            <Note item={note(c.id)} />
          </div>
        ))}
      </div>
    );
  } else if (block.kind === "sbi-builder") {
    const fragments = cfg.fragments as Fragment[];
    const slots = cfg.slots as string[];
    if (slots.every((s) => sbi[s])) answer = { kind: "sbi-builder", picks: { situation: sbi.situation, behavior: sbi.behavior, impact: sbi.impact } };
    body = (
      <div className="flex flex-col gap-4">
        {slots.map((slot) => (
          <div key={slot}>
            <p className="font-semibold text-ink">{SLOT_LABEL[slot] ?? slot}</p>
            <div className="mt-2 flex flex-col gap-1.5" role="group" aria-label={SLOT_LABEL[slot]}>
              {fragments
                .filter((f) => f.slot === slot)
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    disabled={done}
                    aria-pressed={sbi[slot] === f.id}
                    onClick={() => {
                      play("choice");
                      setSbi((s) => ({ ...s, [slot]: f.id }));
                    }}
                    className={`press-wide rounded-2xl border-[1.5px] px-4 py-2.5 text-left transition-colors ${sbi[slot] === f.id ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/20 bg-white/60 text-ink hover:border-ink-pool/60"}`}
                  >
                    {f.text}
                  </button>
                ))}
            </div>
            <Note item={note(slot)} />
          </div>
        ))}
        {answer ? (
          <p className="rounded-2xl bg-paper-deep px-4 py-3 text-ink">
            «{[sbi.situation, sbi.behavior, sbi.impact].map((id) => fragments.find((f) => f.id === id)?.text).join(" ")}»
          </p>
        ) : null}
      </div>
    );
  } else if (block.kind === "quadrant-sort") {
    const items = cfg.items as Item[];
    const quadrants = cfg.quadrants as string[];
    if (items.every((i) => sort[i.id])) answer = { kind: "quadrant-sort", placement: sort };
    body = (
      <div className="flex flex-col gap-3">
        {items.map((it) => (
          <div key={it.id} className="rounded-2xl border-[1.5px] border-ink-pool/15 bg-white/60 p-4">
            <p className="text-ink">{it.text}</p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Квадрант">
              {quadrants.map((q) => (
                <Choice key={q} disabled={done} active={sort[it.id] === q} onClick={() => setSort((s) => ({ ...s, [it.id]: q }))}>
                  {QUADRANT_LABEL[q] ?? q}
                </Choice>
              ))}
            </div>
            <Note item={note(it.id)} />
          </div>
        ))}
      </div>
    );
  }

  async function check() {
    if (!answer) return;
    setBusy(true);
    setError(null);
    const r = await answerWidgetAction(attemptId, block.id, answer);
    setBusy(false);
    if (r.ok) {
      play(r.data.correct ? "correct" : "meterDown");
      setFeedback(r.data);
    } else {
      play("error");
      setError(r.error);
    }
  }

  return (
    <div className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:p-6">
      <p className="text-sm font-semibold text-ink-soft">Задание</p>
      <h3 className="mt-1 font-display text-2xl font-bold text-ink-pool">{block.title}</h3>
      <div className="mt-4">{body}</div>
      <div className="mt-5 flex flex-wrap items-center gap-4" aria-live="polite">
        {feedback ? (
          <p className={`flex items-center gap-2 font-semibold ${feedback.correct ? "text-ok" : "text-danger"}`}>
            {feedback.correct ? <CheckCircle size={22} weight="fill" /> : <XCircle size={22} weight="fill" />}
            {feedback.correct ? "Всё верно!" : "Есть ошибки — разбор под каждым пунктом"}
          </p>
        ) : (
          <button type="button" className="btn-ink" disabled={!answer || busy} onClick={check}>
            {busy ? "Проверяем…" : "Проверить"}
          </button>
        )}
        {error ? <p className="text-danger">{error}</p> : null}
      </div>
    </div>
  );
}

function Note({ item }: { item?: { ok: boolean; note?: string } }) {
  if (!item) return null;
  return <p className={`mt-2 text-sm font-medium ${item.ok ? "text-ok" : "text-danger"}`}>{item.ok ? "Верно" : item.note}</p>;
}
