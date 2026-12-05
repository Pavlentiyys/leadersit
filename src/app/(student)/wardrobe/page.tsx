import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AchievementGallery } from "@/components/student/achievement-gallery";
import { WardrobeView } from "@/components/student/wardrobe-view";
import { requireUser } from "@/server/dal/session";
import { achievementGallery } from "@/server/services/achievements";
import { getCat } from "@/server/services/cats";
import { catalogFor, getLoadout } from "@/server/services/shop";

export const metadata: Metadata = { title: "Гардероб" };

export default function WardrobePage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
      <h1 className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Гардероб</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink">Здесь всё, что у тебя уже есть: по одной вещи на голову, глаза, шею, спину и хвост. Ниже — достижения курса и как их получить.</p>
      <Suspense fallback={<div className="mt-8 h-[32rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Wardrobe />
      </Suspense>
    </main>
  );
}

async function Wardrobe() {
  const user = await requireUser(["student"]);
  const cat = await getCat(user.id);
  if (!cat) redirect("/onboarding/cat");
  const [items, loadout, gallery] = await Promise.all([catalogFor(user.id), getLoadout(user.id), achievementGallery(user.id)]);
  return (
    <>
      <WardrobeView cat={cat} owned={items.filter((i) => i.owned)} loadout={loadout} />
      <AchievementGallery items={gallery} />
    </>
  );
}
