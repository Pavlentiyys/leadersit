"use client";
import { useState } from "react";
import { Reveal } from "@/components/motion";
import { announceHud } from "./hud-live";
import type { AttemptView, SubmitResult } from "@/server/services/attempts";
import { QuizView } from "./quiz-view";
import { ResultView } from "./result-view";
import { ScenarioView } from "./scenario-view";
import { TheoryView } from "./theory-view";

type Stage = "theory" | "scenario" | "quiz" | "result";
const STAGES: { id: Stage; label: string }[] = [
  { id: "theory", label: "Теория" },
  { id: "scenario", label: "Сцена" },
  { id: "quiz", label: "Квиз" },
  { id: "result", label: "Итог" },
];

export function ModulePlayer({ view }: { view: AttemptView }) {
  const [stage, setStage] = useState<Stage>(view.scenario.finished ? "quiz" : view.scenario.step > 0 ? "scenario" : "theory");
  const [scenarioDone, setScenarioDone] = useState(view.scenario.finished);
  const [result, setResult] = useState<SubmitResult | null>(null);

  const reachable = (s: Stage) => (s === "result" ? !!result : s === "quiz" ? scenarioDone && !result : !result);

  return (
    <main className="mx-auto w-full max-w-[72rem] px-5 pt-6 pb-16 sm:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-ink-pool sm:text-3xl">{view.title}</h1>
        <span className="rounded-full border-[1.5px] border-ink-pool/25 px-3 py-1 text-sm font-semibold text-ink">
          {view.kind === "graded" ? `Зачётная попытка ${view.attemptNo} из 3` : "Тренировка — без баллов"}
        </span>
      </div>
      <nav aria-label="Этапы модуля" className="mt-5">
        <ol className="relative flex gap-1.5 overflow-x-auto">
          {STAGES.map((s, i) => {
            const active = s.id === stage;
            return (
              <li key={s.id} className="flex-1">
                <button
                  type="button"
                  disabled={!reachable(s.id)}
                  aria-current={active ? "step" : undefined}
                  onClick={() => setStage(s.id)}
                  className={`flex w-full min-w-24 items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-40 ${
                    active ? "bg-ink-pool text-on-ink" : "bg-ink-pool/6 text-ink hover:bg-ink-pool/12"
                  }`}
                >
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] text-xs tnum ${active ? "border-on-ink/70" : "border-ink-pool/40"}`}>{i + 1}</span>
                  {s.label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* each stage eases in when you switch to it (the scene and the result run their own motion) */}
      <Reveal key={stage} className="mt-8" off={stage === "scenario" || stage === "result"}>
        {stage === "theory" ? <TheoryView view={view} onDone={() => setStage(scenarioDone ? "quiz" : "scenario")} /> : null}
        {stage === "scenario" ? (
          <ScenarioView
            view={view}
            onFinished={() => setScenarioDone(true)}
            onContinue={() => setStage("quiz")}
          />
        ) : null}
        {stage === "quiz" ? (
          <QuizView
            view={view}
            onSubmitted={(r) => {
              setResult(r);
              setStage("result");
              announceHud({ level: r.level.after, coinsDelta: r.reward.coins }); // the header follows at once
            }}
          />
        ) : null}
        {stage === "result" && result ? <ResultView slug={view.slug} result={result} /> : null}
      </Reveal>
    </main>
  );
}
