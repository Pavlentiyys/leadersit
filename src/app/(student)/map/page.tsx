import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ModuleSheet } from "@/components/student/module-sheet";
import { requireUser } from "@/server/dal/session";
import { redirect } from "next/navigation";
import { listModules } from "@/server/services/attempts";
import { getCat } from "@/server/services/cats";

export const metadata: Metadata = { title: "Карта курса" };

export default function MapPage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-10 sm:px-8 lg:px-12">
      <h1 className="font-display text-[clamp(2.2rem,4.4vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] text-ink-pool">Курс «Лидерство в IT»</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink">Модули открываются по порядку и по датам твоей группы. В каждом — теория, сцена с командой и квиз.</p>
      <Suspense fallback={<div className="mt-10 h-80 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <ModuleList />
      </Suspense>
    </main>
  );
}

async function ModuleList() {
  const user = await requireUser(["student"]);
  if (!(await getCat(user.id))) redirect("/onboarding/cat"); // first visit: meet your cat
  const mods = await listModules(user.id);
  if (mods.length === 0) {
    return <p className="mt-10 text-ink-soft">Модули ещё не опубликованы. Загляни позже.</p>;
  }
  return (
    <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {mods.map((m) => (
        <li key={m.slug}>
          {m.access.state === "open" ? (
            <Link href={`/m/${m.slug}`} aria-label={`Модуль ${m.order}: ${m.title}`} className="block rounded-[8px] transition-transform hover:-translate-y-0.5">
              <ModuleSheet module={m} />
            </Link>
          ) : (
            <ModuleSheet module={m} />
          )}
        </li>
      ))}
    </ol>
  );
}
