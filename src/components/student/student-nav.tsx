"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RingCourse, RingRank, RingTeam } from "@/components/brand";

const ITEMS = [
  { href: "/map", label: "Курс", Icon: RingCourse, match: ["/map", "/m/"] },
  { href: "/team", label: "Команда", Icon: RingTeam, match: ["/team"] },
  { href: "/leaderboard", label: "Рейтинг", Icon: RingRank, match: ["/leaderboard"] },
] as const;

type Variant = "top" | "bottom";

/** Static links (no active state) — also the Suspense fallback while the pathname resolves. */
export function NavItems({ variant, active = null }: { variant: Variant; active?: string | null }) {
  return ITEMS.map(({ href, label, Icon }) => {
    const on = active === href;
    return variant === "top" ? (
      <Link
        key={href}
        href={href}
        aria-current={on ? "page" : undefined}
        className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors ${on ? "bg-ink-pool/8 text-ink-pool" : "text-ink hover:bg-ink-pool/6"}`}
      >
        {label}
      </Link>
    ) : (
      <Link
        key={href}
        href={href}
        aria-current={on ? "page" : undefined}
        className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${on ? "text-ink-pool" : "text-ink-soft"}`}
      >
        <Icon size={22} className={on ? "text-coral" : ""} />
        {label}
      </Link>
    );
  });
}

export function StudentNav({ variant }: { variant: Variant }) {
  const path = usePathname();
  const active = ITEMS.find((i) => i.match.some((m) => path === m || path.startsWith(m.endsWith("/") ? m : `${m}/`)))?.href ?? null;
  return <NavItems variant={variant} active={active} />;
}
