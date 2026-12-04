import type { Metadata } from "next";
import { Suspense } from "react";
import { CatOnboarding } from "@/components/student/cat-onboarding";
import { requireUser } from "@/server/dal/session";
import { getCat } from "@/server/services/cats";

export const metadata: Metadata = { title: "Твой кот" };

export default function CatOnboardingPage() {
  return (
    <main className="mx-auto w-full max-w-[72rem] px-5 py-10 sm:px-8">
      <h1 className="marble-text font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em]">Собери своего кота</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink">Он будет твоим аватаром в рейтинге группы — вместо имени и фото. Поменять можно в любой момент.</p>
      <div className="mt-8">
        <Suspense fallback={<div className="aspect-square w-full max-w-xl animate-pulse rounded-[28px] bg-bath" />}>
          <Creator />
        </Suspense>
      </div>
    </main>
  );
}

async function Creator() {
  const user = await requireUser(["student"]);
  const current = await getCat(user.id);
  return <CatOnboarding initial={current ?? undefined} />;
}
