import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ProfileCard } from "@/components/student/profile-card";
import { ProfileForm } from "@/components/student/profile-form";
import { requireUser } from "@/server/dal/session";
import { ownProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Профиль" };

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
      <h1 className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Профиль</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink">Расскажи команде, что умеешь: по навыкам тебя проще позвать в команду. Рядом — превью: так профиль видят однокурсники.</p>
      <Suspense fallback={<div className="mt-8 h-[36rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Profile />
      </Suspense>
    </main>
  );
}

async function Profile() {
  const user = await requireUser(["student"]);
  const view = await ownProfile(user.id);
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
        <ProfileCard view={asClassmate} emptyHint="Пусто — заполни слева." />
        <p className="text-sm text-ink-soft">
          Преподаватель видит ещё имя, фамилию и учебный рейтинг ({view.rating?.toLocaleString("ru-RU") ?? "—"}).
        </p>
      </section>
    </div>
  );
}
