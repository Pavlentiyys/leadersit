import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";

/** Header, way back and loading state shared by the pages under the teacher's cabinet. */
export function TeacherShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[100dvh]">
      <header className="border-b border-ink-pool/10 bg-paper">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Wordmark />
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[90rem] px-5 py-8 sm:px-8 lg:px-12">
        <Link href="/teacher" className="text-sm font-semibold text-ink-pool underline">
          ← Кабинет преподавателя
        </Link>
        <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>{children}</Suspense>
      </main>
    </div>
  );
}

/** Switch between a group's pages. */
export function GroupTabs({ groupId, active }: { groupId: string; active: "analytics" | "reviews" }) {
  const tabs = [
    ["analytics", "Аналитика и отчёты", `/teacher/groups/${groupId}`],
    ["reviews", "Peer-review", `/teacher/groups/${groupId}/reviews`],
  ] as const;
  return (
    <nav aria-label="Разделы группы" className="mt-4 flex flex-wrap gap-2">
      {tabs.map(([key, label, href]) => (
        <Link
          key={key}
          href={href}
          aria-current={active === key ? "page" : undefined}
          className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold ${active === key ? "bg-ink-pool text-on-ink" : "border border-ink-pool/20 text-ink-pool hover:bg-ink-pool/6"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
