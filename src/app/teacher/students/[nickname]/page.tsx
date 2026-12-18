import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { PeerResults } from "@/components/student/peer-results";
import { ProfileCard } from "@/components/student/profile-card";
import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { peerResultsFor } from "@/server/services/peer";
import { profileByNickname } from "@/server/services/profile";
import { nicknameParam } from "@/lib/nickname-param";

export const metadata: Metadata = { title: "Профиль студента" };

/** FR-02 for the teacher: the full profile (name, rating) of a student in one of their groups. */
export default function TeacherStudentPage({ params }: PageProps<"/teacher/students/[nickname]">) {
  return (
    <div className="min-h-[100dvh]">
      <header className="border-b border-ink-pool/10 bg-paper">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Wordmark />
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[56rem] px-5 py-8 sm:px-8">
        <Link href="/teacher" className="text-sm font-semibold text-ink-pool underline">
          ← Кабинет преподавателя
        </Link>
        <Suspense fallback={<div className="mt-6 h-[32rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
          <Student params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Student({ params }: { params: PageProps<"/teacher/students/[nickname]">["params"] }) {
  const nickname = nicknameParam((await params).nickname);
  const user = await requireUser(["teacher", "admin"]);
  if (!nickname) notFound();
  const view = await profileByNickname({ id: user.id, role: user.role as Role }, nickname);
  if (!view) notFound();
  const reviews = view.userId ? await peerResultsFor(view.userId, true) : [];
  return (
    <div className="mt-6 flex flex-col gap-8">
      <ProfileCard view={view} headingLevel={1} viewer="teacher" />
      <section aria-labelledby="peer-title">
        <h2 id="peer-title" className="font-display text-2xl font-bold text-ink-pool">
          Peer-review
        </h2>
        <PeerResults results={reviews} empty="Завершённых раундов с отзывами пока нет." />
      </section>
    </div>
  );
}
