"use client";
import { List } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { RingCourse, RingProfile, RingRank, RingShop, RingTeam, RingWardrobe } from "@/components/brand";

const ITEMS = [
  { href: "/map", label: "Курс", Icon: RingCourse, match: ["/map", "/m/"] },
  { href: "/team", label: "Команда", Icon: RingTeam, match: ["/team"] },
  { href: "/leaderboard", label: "Рейтинг", Icon: RingRank, match: ["/leaderboard"] },
  { href: "/shop", label: "Магазин", Icon: RingShop, match: ["/shop"] },
  { href: "/wardrobe", label: "Гардероб", Icon: RingWardrobe, match: ["/wardrobe"] },
  { href: "/profile", label: "Профиль", Icon: RingProfile, match: ["/profile", "/u/"] },
] as const;

/** The phone tab bar keeps the three daily sections in thumb reach; the rest sit behind «Меню». */
const TABS = ITEMS.slice(0, 3);
const MORE = ITEMS.slice(3);

type Variant = "top" | "bottom";

function activeFor(path: string) {
  return ITEMS.find((i) => i.match.some((m) => path === m || path.startsWith(m.endsWith("/") ? m : `${m}/`)))?.href ?? null;
}

/** Static links (no active state) — also the Suspense fallback while the pathname resolves. */
export function NavItems({ variant, active = null }: { variant: Variant; active?: string | null }) {
  if (variant === "top") {
    return ITEMS.map(({ href, label }) => {
      const on = active === href;
      return (
        <Link
          key={href}
          href={href}
          aria-current={on ? "page" : undefined}
          className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors ${on ? "bg-ink-pool/8 text-ink-pool" : "text-ink hover:bg-ink-pool/6"}`}
        >
          {label}
        </Link>
      );
    });
  }
  return (
    <>
      {TABS.map(({ href, label, Icon }) => {
        const on = active === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold ${on ? "text-ink-pool" : "text-ink-soft"}`}
          >
            <Icon size={22} className={on ? "text-coral" : ""} />
            {label}
          </Link>
        );
      })}
      <MoreMenu active={active} />
    </>
  );
}

/** The burger: a popover sheet above the tab bar; light-dismiss and Esc come with the popover API. */
function MoreMenu({ active }: { active: string | null }) {
  const sheet = useRef<HTMLDivElement>(null);
  const inside = MORE.some((i) => i.href === active);
  return (
    <>
      <button
        type="button"
        popoverTarget="student-more"
        aria-controls="student-more"
        className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold ${inside ? "text-ink-pool" : "text-ink-soft"}`}
      >
        <List size={22} weight="bold" aria-hidden="true" className={inside ? "text-coral" : ""} />
        Меню
      </button>
      <div
        ref={sheet}
        id="student-more"
        popover="auto"
        role="region"
        aria-label="Другие разделы"
        className="more-sheet inset-x-0 top-auto bottom-[calc(3.5rem+env(safe-area-inset-bottom))] m-0 w-full max-w-none border-t border-ink-pool/10 bg-paper px-3 pt-3 pb-4 text-ink shadow-[0_-12px_30px_-16px_oklch(31%_0.11_268/0.45)]"
      >
        <ul className="mx-auto grid max-w-md gap-1">
          {MORE.map(({ href, label, Icon }) => {
            const on = active === href;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={on ? "page" : undefined}
                  onClick={() => sheet.current?.hidePopover()}
                  className={`flex min-h-12 items-center gap-3 rounded-[var(--radius-field)] px-4 font-semibold ${on ? "bg-ink-pool/8 text-ink-pool" : "hover:bg-ink-pool/6"}`}
                >
                  <Icon size={22} className={on ? "text-coral" : "text-ink-soft"} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

export function StudentNav({ variant }: { variant: Variant }) {
  const path = usePathname();
  return <NavItems variant={variant} active={activeFor(path)} />;
}
