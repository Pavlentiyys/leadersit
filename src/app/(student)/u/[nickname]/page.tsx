import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ProfileCard } from "@/components/student/profile-card";
import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { profileByNickname } from "@/server/services/profile";
import { nicknameParam } from "@/lib/nickname-param";

export const metadata: Metadata = { title: "Профиль однокурсника" };

/** A classmate's profile (same course only — anyone else gets 404, as for a missing nickname). */
export default function ClassmatePage({ params }: PageProps<"/u/[nickname]">) {
  return (
    <main className="mx-auto w-full max-w-[56rem] px-5 py-8 sm:px-8 sm:py-10">
      <Link href="/leaderboard" className="text-sm font-semibold text-ink-pool underline">
        ← Рейтинг
      </Link>
      <Suspense fallback={<div className="mt-6 h-[32rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
        <Classmate params={params} />
      </Suspense>
    </main>
  );
}

async function Classmate({ params }: { params: PageProps<"/u/[nickname]">["params"] }) {
  const nickname = nicknameParam((await params).nickname);
  const user = await requireUser(["student"]);
  if (!nickname) notFound();
  const view = await profileByNickname({ id: user.id, role: user.role as Role }, nickname);
  if (!view) notFound();
  if (view.audience === "self") redirect("/profile");
  return (
    <div className="mt-6">
      <ProfileCard view={view} headingLevel={1} />
    </div>
  );
}
