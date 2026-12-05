"use client";
import { CheckCircle, XCircle } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { answerQuestionAction, markSeenAction } from "@/actions/attempt";
import { RingArrow, TuxedoCat } from "@/components/brand";
import type { TheoryBlockDTO } from "@/domain/dto";
import { play } from "@/lib/sound";
import type { AttemptView } from "@/server/services/attempts";
import { WidgetBlock } from "./widgets";

export function TheoryView({ view, onDone }: { view: AttemptView; onDone: () => void }) {
  const pending = useRef(new Set<string>());
  const seen = useRef(new Set(view.theory.seen));

  // Mark blocks as read when they have been on screen; flush in small batches.
  useEffect(() => {
    const flush = () => {
      if (!pending.current.size) return;
      const ids = [...pending.current];
      pending.current.clear();
      void markSeenAction(view.id, ids);
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.block!;
          if (e.isIntersecting && !seen.current.has(id)) {
            seen.current.add(id);
            pending.current.add(id);
          }
        }
      },
      { threshold: 0.6 },
    );
    document.querySelectorAll<HTMLElement>("[data-block]").forEach((el) => io.observe(el));
    const t = setInterval(flush, 2500);
    return () => {
      io.disconnect();
      clearInterval(t);
      flush();
    };
  }, [view.id]);

  return (
    <article className="mx-auto max-w-[44rem]">
      <div className="flex flex-col gap-8">
        {view.theory.blocks.map((b) => (
          <section key={b.id} data-block={b.id}>
            <Block block={b} attemptId={view.id} answered={b.id in view.theory.answered} />
          </section>
        ))}
      </div>
      <div className="mt-12 flex justify-end">
        <button
          type="button"
          className="btn-ink"
          onClick={() => {
            play("click");
            onDone();
          }}
        >
          К сцене с командой <RingArrow size={22} />
        </button>
      </div>
    </article>
  );
}

function Block({ block, attemptId, answered }: { block: TheoryBlockDTO; attemptId: string; answered: boolean }) {
  switch (block.type) {
    case "text":
      return (
        <div>
          {block.title ? <h2 className="font-display text-[1.75rem] leading-tight font-bold text-ink-pool">{block.title}</h2> : null}
          <div className="mt-3 flex flex-col gap-3 text-[1.075rem] leading-[1.7] text-ink">
            {block.body.split("\n").filter(Boolean).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </div>
      );
    case "tip":
      return (
        <aside className="flex items-start gap-4 rounded-[var(--radius-sheet)] border-[1.5px] border-coral/40 bg-coral/8 p-5">
          <TuxedoCat className="w-14 shrink-0" title="Котлид" />
          <div>
            <p className="font-display text-lg font-bold text-coral">Совет кота</p>
            <p className="mt-1 text-[1.05rem] leading-relaxed text-ink">{block.body}</p>
          </div>
        </aside>
      );
    case "question":
      return <MiniQuestion block={block} attemptId={attemptId} alreadyAnswered={answered} />;
    case "widget":
      return <WidgetBlock block={block} attemptId={attemptId} />;
  }
}

function MiniQuestion({ block, attemptId, alreadyAnswered }: { block: Extract<TheoryBlockDTO, { type: "question" }>; attemptId: string; alreadyAnswered: boolean }) {
  const [state, setState] = useState<{ picked: string; correct: boolean; correctOption: string; explanation: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick(optionId: string) {
    if (state || busy) return;
    setBusy(true);
    const r = await answerQuestionAction(attemptId, block.id, optionId);
    setBusy(false);
    if (r.ok) {
      play(r.data.correct ? "correct" : "meterDown"); // a wrong answer is a soft dip, not a buzzer
      setState({ picked: optionId, ...r.data });
    } else play("error");
  }

  return (
    <div className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:p-6">
      <p className="text-sm font-semibold text-ink-soft">Проверь себя{alreadyAnswered && !state ? " · первый ответ уже засчитан" : ""}</p>
      <p className="mt-2 font-display text-xl leading-snug text-ink">{block.prompt}</p>
      <div className="mt-4 flex flex-col gap-2" role="group" aria-label="Варианты ответа">
        {block.options.map((o) => {
          const isPicked = state?.picked === o.id;
          const isRight = state?.correctOption === o.id;
          return (
            <button
              key={o.id}
              type="button"
              disabled={!!state || busy}
              onClick={() => pick(o.id)}
              className={`press-wide flex items-center gap-3 rounded-2xl border-[1.5px] px-4 py-3 text-left font-medium transition-colors ${
                state && isRight ? "border-ok bg-ok/10" : state && isPicked ? "border-danger bg-danger/8" : "border-ink-pool/20 bg-white/60 hover:border-ink-pool/60"
              } disabled:cursor-default`}
            >
              {state && isRight ? <CheckCircle size={20} weight="fill" className="shrink-0 text-ok" /> : state && isPicked ? <XCircle size={20} weight="fill" className="shrink-0 text-danger" /> : <span className="size-5 shrink-0 rounded-full border-[1.5px] border-ink-pool/40" />}
              {o.text}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">{state ? <p className="mt-4 text-[1.02rem] leading-relaxed text-ink">{state.explanation}</p> : null}</div>
    </div>
  );
}
