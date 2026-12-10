import type { Metadata } from "next";
import { Suspense } from "react";
import { Reveal } from "@/components/motion";
import { PeerResults } from "@/components/student/peer-results";
import { ReviewForm } from "@/components/student/review-form";
import { plural } from "@/lib/plural";
import { requireUser } from "@/server/dal/session";
import { myOpenRound, peerResultsFor } from "@/server/services/peer";

export const metadata: Metadata = { title: "Peer-review" };
const df = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

export default function ReviewsPage() {
  return (
    <main className="mx-auto w-full max-w-[56rem] px-5 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Peer-review</h1>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Reviews />
      </Suspense>
    </main>
  );
}

async function Reviews() {
  const user = await requireUser(["student"]);
  const actor = { id: user.id, role: "student" as const };
  const [round, results] = await Promise.all([myOpenRound(actor), peerResultsFor(user.id, false)]);
  return (
    <Reveal className="mt-4 flex flex-col gap-10">
      {round ? (
        <section aria-label={round.title}>
          <p className="max-w-2xl text-lg text-ink">
            <b>{round.title}.</b> {round.anonymous ? "Твоё имя увидит только преподаватель." : "Твой ник увидят те, о ком ты пишешь."} Результаты откроются, когда преподаватель завершит раунд.
            {round.bonusPoints ? ` За все сданные отзывы — +${round.bonusPoints} к рейтингу.` : ""}
          </p>
          {round.deadlineAt ? (
            <p className={`mt-2 font-semibold ${round.overdue ? "text-danger" : "text-ink"}`}>{round.overdue ? `Срок прошёл ${df.format(round.deadlineAt)} — отзывы больше не принимаются.` : `Сдать до ${df.format(round.deadlineAt)} (МСК).`}</p>
          ) : null}
          <p className="mt-2 text-ink-soft">
            Сдано {round.reviews.filter((r) => r.scores).length} из {round.reviews.length} {plural(round.reviews.length, "отзыва", "отзывов", "отзывов")}
          </p>
          <ul className="mt-5 flex flex-col gap-4">
            {round.reviews.map((r) => (
              <li key={r.id}>
                <ReviewForm review={r} disabled={round.overdue} />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="max-w-2xl text-lg text-ink">Сейчас оценивать никого не нужно. Когда преподаватель начнёт раунд, на странице команды появится напоминание.</p>
      )}
      <section aria-labelledby="about-me">
        <h2 id="about-me" className="font-display text-2xl font-bold text-ink-pool">
          Что написали о тебе
        </h2>
        <PeerResults results={results} empty="Пока пусто: отзывы видны после завершения раунда." />
      </section>
    </Reveal>
  );
}
