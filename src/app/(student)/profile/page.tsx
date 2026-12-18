import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ProfileCard } from "@/components/student/profile-card";
import { PeerResults } from "@/components/student/peer-results";
import { ProfileForm } from "@/components/student/profile-form";
import { SignOutButton } from "@/components/sign-out-button";
import { requireUser } from "@/server/dal/session";
import { peerResultsFor } from "@/server/services/peer";
import { ownProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Профиль" };

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
      <h1 className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Профиль</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink">Расскажи команде, что умеешь: по навыкам тебя проще позвать в команду. Превью ниже, а на широком экране справа: так профиль видят однокурсники.</p>
      <Suspense fallback={<div className="mt-8 h-[36rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Profile />
      </Suspense>
      {/* the account's exit lives at the very bottom of the profile, not in the header */}
      <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-ink-pool/10 pt-6">
        <p className="text-sm text-ink-soft">Прогресс сохраняется сам, выйти можно в любой момент.</p>
        <SignOutButton />
      </div>
    </main>
  );
}

async function Profile() {
  const user = await requireUser(["student"]);
  const [view, reviews] = await Promise.all([ownProfile(user.id), peerResultsFor(user.id, false)]);
  if (!view) redirect("/map");
  // what classmates get: the service drops these two for them, the preview mirrors that
  const asClassmate = { ...view, audience: "classmate" as const, name: null, rating: null };
  return (
    <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <ProfileForm initial={{ firstName: view.name?.firstName ?? "", lastName: view.name?.lastName ?? "", skills: view.skills, about: view.about }} />
      <section aria-labelledby="preview-title" className="flex flex-col gap-3">
        <h2 id="preview-title" className="text-sm font-semibold tracking-wide text-ink-soft uppercase">
          Так тебя видят однокурсники
        </h2>
        <ProfileCard view={asClassmate} emptyHint="Пока пусто. Заполни форму профиля." />
        <p className="text-sm text-ink-soft">
          Преподаватель видит ещё имя, фамилию и учебный рейтинг ({view.rating?.toLocaleString("ru-RU") ?? "—"}).
        </p>
      </section>
      <section aria-labelledby="reviews-title" className="lg:col-span-2">
        <div className="flex flex-wrap items-baseline gap-x-4">
          <h2 id="reviews-title" className="font-display text-2xl font-bold text-ink-pool">
            Отзывы о тебе
          </h2>
          <Link href="/reviews" className="font-semibold text-ink-pool underline">
            Peer-review
          </Link>
        </div>
        <p className="mt-1 text-sm text-ink-soft">Их видишь ты и преподаватель, однокурсники — нет.</p>
        <PeerResults results={reviews} empty="Пока пусто: отзывы появятся, когда преподаватель проведёт peer-review." />
      </section>
    </div>
  );
}
