"use client";
import { useState, useTransition } from "react";
import { submitReviewAction } from "@/actions/team";
import { CatBadge } from "@/components/cat-badge";
import { CRITERIA, type CriterionKey } from "@/domain/peer";
import { play } from "@/lib/sound";
import type { MyReview } from "@/server/services/peer";

/** One review: four 1–5 scores and a comment. Can be rewritten until the round ends. */
export function ReviewForm({ review, disabled }: { review: MyReview; disabled: boolean }) {
  const [scores, setScores] = useState<Partial<Record<CriterionKey, number>>>(review.scores ?? {});
  const [comment, setComment] = useState(review.comment);
  const [saved, setSaved] = useState(!!review.scores);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = `review-${review.id}`;

  return (
    <form
      aria-labelledby={`${id}-title`}
      className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await submitReviewAction(review.id, { scores, comment });
          if (!r.ok) {
            play("error");
            return setError(r.error);
          }
          play(r.data.allDone ? "fanfare" : "send");
          setSaved(true);
        });
      }}
    >
      <div className="flex items-center gap-3">
        <CatBadge spec={review.cat} size={48} />
        <h2 id={`${id}-title`} className="font-display text-2xl font-bold text-ink">
          {review.nickname}
        </h2>
        {saved ? (
          <span role="status" className="ml-auto rounded-full bg-ok/12 px-3 py-1 text-sm font-semibold text-ok">
            Отзыв сдан
          </span>
        ) : null}
      </div>
      <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {CRITERIA.map((c) => (
          <fieldset key={c.key} disabled={disabled || pending}>
            <legend className="text-ink">
              <b>{c.title}</b> <span className="text-sm text-ink-soft">— {c.hint.toLowerCase()}</span>
            </legend>
            <div className="mt-2 flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <label
                  key={n}
                  className="press grid size-11 cursor-pointer place-items-center rounded-full border-[1.5px] border-ink-pool/30 font-semibold text-ink tnum has-checked:border-ink-pool has-checked:bg-ink-pool has-checked:text-on-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-coral"
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`${id}-${c.key}`}
                    value={n}
                    checked={scores[c.key] === n}
                    onChange={() => {
                      setScores((s) => ({ ...s, [c.key]: n }));
                      setSaved(false);
                    }}
                    aria-label={`${c.title}: ${n} из 5`}
                  />
                  {n}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <label className="mt-5 flex flex-col gap-1 font-semibold text-ink">
        Что получается хорошо и что можно улучшить
        <textarea
          className="field field-area font-normal"
          value={comment}
          maxLength={1000}
          disabled={disabled || pending}
          onChange={(e) => {
            setComment(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      {error ? (
        <p className="mt-2 text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {disabled ? null : (
        <button type="submit" className="btn-ink mt-4" disabled={pending || saved}>
          {review.scores ? "Обновить отзыв" : "Сдать отзыв"}
        </button>
      )}
    </form>
  );
}
