import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ShopView } from "@/components/student/shop-view";
import { requireUser } from "@/server/dal/session";
import { getCat } from "@/server/services/cats";
import { catalogFor, coinsOf, getLoadout } from "@/server/services/shop";

export const metadata: Metadata = { title: "Магазин" };

export default function ShopPage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
      <h1 className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Магазин</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink">
        Монеты приходят за модули: за первое прохождение и за каждый новый рекорд. Любую вещь можно сначала примерить. Самые редкие не продаются — их дают за достижения.
      </p>
      <Suspense fallback={<div className="mt-8 h-[32rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Shop />
      </Suspense>
    </main>
  );
}

async function Shop() {
  const user = await requireUser(["student"]);
  const cat = await getCat(user.id);
  if (!cat) redirect("/onboarding/cat");
  const [items, coins, loadout] = await Promise.all([catalogFor(user.id), coinsOf(user.id), getLoadout(user.id)]);
  return <ShopView cat={cat} items={items} coins={coins} loadout={loadout} />;
}
