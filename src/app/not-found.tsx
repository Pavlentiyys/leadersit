import type { Metadata } from "next";
import Link from "next/link";
import { KotlidMark } from "@/components/brand";

export const metadata: Metadata = { title: "Страница не найдена" };

/**
 * Shown for missing routes and for anything a viewer may not see (a profile outside the course,
 * someone else's module) — the two are deliberately indistinguishable. Inside a streamed page the
 * HTTP status may already be 200; Next adds `noindex` either way.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60dvh] w-full max-w-[40rem] flex-col items-start justify-center gap-4 px-5 py-16 sm:px-8" data-testid="not-found">
      <KotlidMark className="size-14" />
      <h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] leading-[1.05] font-bold tracking-[-0.02em] text-ink-pool">Здесь ничего нет</h1>
      <p className="text-lg text-ink">Такой страницы нет или она тебе недоступна. Капля ушла в другую сторону.</p>
      <Link href="/" className="btn-line h-11 px-5">
        На главную
      </Link>
    </main>
  );
}
