import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { NavItems, StudentNav } from "@/components/student/student-nav";
import { requireUser } from "@/server/dal/session";
import { getHud } from "@/server/services/profile";

export default function StudentLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className="sticky top-0 z-20 border-b border-ink-pool/10 bg-paper/92 backdrop-blur-[3px]">
        <div className="mx-auto flex h-16 w-full max-w-[90rem] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
          <div className="flex items-center gap-5">
            <Link href="/map" aria-label="Карта курса">
              <Wordmark />
            </Link>
            <nav className="hidden items-center gap-1 sm:flex" aria-label="Разделы">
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
      <div className="flex-1 pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pb-0">{children}</div>
      {/* below sm the sections live in a bottom tab bar, within thumb reach */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-ink-pool/10 bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-[3px] sm:hidden"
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
  const hud = await getHud(user.id);
  const blocks = 8;
  const filled = Math.round((hud.into / Math.max(1, hud.span)) * blocks);
  return (
    <div className="flex items-center gap-3 sm:gap-5">
      <div className="flex items-center gap-2" aria-label={`Уровень ${hud.level}, ${hud.into} из ${hud.span} XP до следующего`}>
        <span className="grid size-9 place-items-center rounded-full bg-ink-pool font-display text-lg font-bold text-on-ink tnum">{hud.level}</span>
        <span className="hidden gap-0.5 sm:flex" aria-hidden="true">
          {Array.from({ length: blocks }, (_, i) => (
            <span key={i} className={`h-3 w-3 rounded-[3px] ${i < filled ? "bg-tide" : "bg-ink-pool/12"}`} />
          ))}
        </span>
      </div>
      <span className="flex items-center gap-1.5 font-semibold text-ink tnum" aria-label={`${hud.coins} монет`}>
        <span className="grid size-6 place-items-center rounded-full border-2 border-ink-pool/70 bg-saffron" aria-hidden="true">
          <span className="size-2 rounded-full bg-ink-pool/70" />
        </span>
        {hud.coins}
      </span>
      <Link href="/onboarding/cat" className="hidden text-sm font-semibold text-ink-pool underline md:inline">
        {user.nickname}
      </Link>
      <SignOutButton />
    </div>
  );
}
