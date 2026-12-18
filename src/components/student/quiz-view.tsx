"use client";
import { useState } from "react";
import { submitAction } from "@/actions/attempt";
import type { QuizQuestionDTO } from "@/domain/dto";
import type { QuizAnswer } from "@/domain/quiz";
import { play } from "@/lib/sound";
import type { AttemptView, SubmitResult } from "@/server/services/attempts";

export function QuizView({ view, onSubmitted }: { view: AttemptView; onSubmitted: (r: SubmitResult) => void }) {
  const [answers, setAnswers] = useState<Record<string, QuizAnswer>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const answered = view.quiz.filter((q) => isAnswered(q, answers[q.id])).length;

  const missing = view.quiz.length - answered;
  // a graded attempt is one of three: unanswered questions get one explicit "are you sure"
  const askFirst = view.kind === "graded" && missing > 0;

  async function submit() {
    setConfirming(false);
    play("click");
    setBusy(true);
    setError(null);
    const r = await submitAction(view.id, answers);
    setBusy(false);
    if (r.ok) onSubmitted(r.data);
    else {
      play("error");
      setError(r.error);
    }
  }

  return (
    <div className="mx-auto max-w-[44rem]">
      <p className="text-ink-soft">
        {view.quiz.length} вопросов. Результат и темы с ошибками покажем сразу, а правильные ответы — когда закончатся зачётные попытки.
      </p>
      <ol className="mt-6 flex flex-col gap-6">
        {view.quiz.map((q, i) => (
          <li key={q.id} className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:p-6">
            <p className="text-sm font-semibold text-ink-soft tnum">
              Вопрос {i + 1} из {view.quiz.length}
              {q.type === "multi" ? " · несколько ответов" : q.type === "match" ? " · сопоставь" : ""}
            </p>
            <p className="mt-2 font-display text-xl leading-snug text-ink">{q.prompt}</p>
            <div className="mt-4">
              <QuestionInput q={q} value={answers[q.id]} onChange={(a) => {
                  play("choice");
                  setAnswers((s) => ({ ...s, [q.id]: a }));
                }} />
            </div>
          </li>
        ))}
      </ol>
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[1.75rem] bg-paper/95 p-2 pl-5 shadow-sheet lg:bottom-4">
        {confirming ? (
          <>
            <span role="alert" className="py-1 font-semibold text-ink">
              Без ответа {missing} из {view.quiz.length}. Они засчитаются неверными, а попытка потратится.
            </span>
            <span className="flex flex-wrap gap-2">
              <button type="button" className="btn-line" onClick={() => setConfirming(false)}>
                К вопросам
              </button>
              <button type="button" className="btn-ink" disabled={busy} onClick={submit}>
                Всё равно сдать
              </button>
            </span>
          </>
        ) : (
          <>
            <span className="font-semibold text-ink tnum">
              Отвечено {answered} из {view.quiz.length}
            </span>
            <button type="button" className="btn-ink" disabled={busy} onClick={askFirst ? () => setConfirming(true) : submit}>
              {busy ? "Сдаём…" : view.kind === "graded" ? "Сдать попытку" : "Завершить тренировку"}
            </button>
          </>
        )}
      </div>
      {error ? <p className="mt-3 text-danger" role="alert">{error}</p> : null}
      {answered < view.quiz.length ? <p className="mt-3 text-sm text-ink-soft">Вопросы без ответа считаются неверными.</p> : null}
    </div>
  );
}

function isAnswered(q: QuizQuestionDTO, a?: QuizAnswer) {
  if (!a) return false;
  if (a.type === "multi") return a.choices.length > 0;
  if (a.type === "match" && q.type === "match") return Object.keys(a.pairs).length === q.left.length;
  return true;
}

const optionCls = (active: boolean) =>
  `press-wide flex w-full items-center gap-3 rounded-2xl border-[1.5px] px-4 py-3 text-left font-medium transition-colors ${
    active ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/20 bg-white/60 text-ink hover:border-ink-pool/60"
  }`;

function QuestionInput({ q, value, onChange }: { q: QuizQuestionDTO; value?: QuizAnswer; onChange: (a: QuizAnswer) => void }) {
  switch (q.type) {
    case "single":
      return (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label={q.prompt}>
          {q.options.map((o) => {
            const on = value?.type === "single" && value.choice === o.id;
            return (
              <button key={o.id} type="button" role="radio" aria-checked={on} className={optionCls(on)} onClick={() => onChange({ type: "single", choice: o.id })}>
                <span className={`size-5 shrink-0 rounded-full border-[1.5px] ${on ? "border-on-ink bg-coral" : "border-ink-pool/40"}`} />
                {o.text}
              </button>
            );
          })}
        </div>
      );
    case "multi": {
      const chosen = value?.type === "multi" ? value.choices : [];
      return (
        <div className="flex flex-col gap-2" role="group" aria-label={q.prompt}>
          {q.options.map((o) => {
            const on = chosen.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                className={optionCls(on)}
                onClick={() => onChange({ type: "multi", choices: on ? chosen.filter((c) => c !== o.id) : [...chosen, o.id] })}
              >
                <span className={`size-5 shrink-0 rounded-md border-[1.5px] ${on ? "border-on-ink bg-coral" : "border-ink-pool/40"}`} />
                {o.text}
              </button>
            );
          })}
        </div>
      );
    }
    case "truefalse":
      return (
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={q.prompt}>
          {[
            { v: true, label: "Верно" },
            { v: false, label: "Неверно" },
          ].map(({ v, label }) => {
            const on = value?.type === "truefalse" && value.value === v;
            return (
              <button key={label} type="button" role="radio" aria-checked={on} className={`${optionCls(on)} justify-center`} onClick={() => onChange({ type: "truefalse", value: v })}>
                {label}
              </button>
            );
          })}
        </div>
      );
    case "match": {
      const pairs = value?.type === "match" ? value.pairs : {};
      return (
        <div className="flex flex-col gap-3">
          {q.left.map((l) => (
            <div key={l.id} className="rounded-2xl border-[1.5px] border-ink-pool/15 bg-white/60 p-3">
              <p className="font-semibold text-ink">{l.text}</p>
              <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label={l.text}>
                {q.right.map((r) => {
                  const on = pairs[l.id] === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => onChange({ type: "match", pairs: { ...pairs, [l.id]: r.id } })}
                      className={`rounded-full border-[1.5px] px-3 py-1.5 text-sm font-semibold ${on ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/25 text-ink hover:border-ink-pool/60"}`}
                    >
                      {r.text}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    }
  }
}
