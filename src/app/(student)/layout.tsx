import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand";
import { Coin } from "@/components/cosmetics";
import { CatBadge } from "@/components/cat-badge";
import { SoundToggle } from "@/components/sound-toggle";
import { NavItems, StudentNav } from "@/components/student/student-nav";
import { requireUser } from "@/server/dal/session";
import { plural } from "@/lib/plural";
import { getHud } from "@/server/services/profile";
import { getCat } from "@/server/services/cats";
import { HudNumber } from "@/components/student/hud-live";

export default function StudentLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="sticky top-0 z-20 border-b border-ink-pool/10 bg-paper/92 backdrop-blur-[3px]">
        <div className="mx-auto flex h-16 w-full max-w-[90rem] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
          <div className="flex items-center gap-5">
            <Link href="/map" aria-label="Карта курса">
              <Wordmark />
            </Link>
            <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Разделы">
              <Suspense fallback={<NavItems variant="top" />}>
                <StudentNav variant="top" />
              </Suspense>
            </nav>
          </div>
          <Suspense fallback={<div className="h-9 w-48 animate-pulse rounded-full bg-ink-pool/8" />}>
            <Hud />
          </Suspense>
        </div>
      </header>
      <div className="flex-1 pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
      {/* below lg the sections live in a bottom tab bar, within thumb reach */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-ink-pool/10 bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-[3px] lg:hidden"
        aria-label="Разделы"
      >
        <Suspense fallback={<NavItems variant="bottom" />}>
          <StudentNav variant="bottom" />
        </Suspense>
      </nav>
    </div>
  );
}

async function Hud() {
  const user = await requireUser(["student"]);
  const [hud, cat] = await Promise.all([getHud(user.id), getCat(user.id)]);
  const blocks = 8;
  const filled = Math.round((hud.into / Math.max(1, hud.span)) * blocks);
  return (
    <div className="flex items-center gap-2 sm:gap-5 lg:gap-3 xl:gap-5">
      <div className="flex items-center gap-2" aria-label={`Уровень ${hud.level}, ${hud.into} из ${hud.span} XP до следующего`}>
        <span className="grid size-9 place-items-center rounded-full bg-ink-pool font-display text-lg font-bold text-on-ink tnum">
          <HudNumber kind="level" initial={hud.level} />
        </span>
        <span className="hidden gap-0.5 sm:flex lg:hidden xl:flex" aria-hidden="true">
          {Array.from({ length: blocks }, (_, i) => (
            <span key={i} className={`h-3 w-3 rounded-[3px] ${i < filled ? "bg-tide" : "bg-ink-pool/12"}`} />
          ))}
        </span>
      </div>
      <Link
        href="/shop"
        className="flex items-center gap-1.5 rounded-full px-1.5 py-1 font-semibold text-ink tnum hover:bg-ink-pool/6"
        aria-label={`${hud.coins} ${plural(hud.coins, "монета", "монеты", "монет")} — в магазин`}
      >
        <Coin className="size-6" />
        <span data-testid="hud-coins">
          <HudNumber kind="coins" initial={hud.coins} />
        </span>
      </Link>
      <SoundToggle />
      {/* the way to the profile (and to the sign-out at its bottom) is the student's own cat */}
      <Link
        href="/profile"
        className="grid size-11 place-items-center rounded-full ring-ink-pool/20 transition hover:ring-2 focus-visible:ring-2"
        aria-label={`${user.nickname}: мой профиль`}
        data-testid="hud-avatar"
      >
        <CatBadge spec={cat} size={40} className="rounded-full" />
      </Link>
    </div>
  );
}
