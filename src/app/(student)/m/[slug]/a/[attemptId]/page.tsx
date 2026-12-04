import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModulePlayer } from "@/components/student/module-player";
import { requireUser } from "@/server/dal/session";
import { AttemptError, getAttemptView } from "@/server/services/attempts";

export default function AttemptPage({ params }: PageProps<"/m/[slug]/a/[attemptId]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-10 h-96 w-full max-w-[72rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />}>
      <Attempt params={params} />
    </Suspense>
  );
}

async function Attempt({ params }: { params: PageProps<"/m/[slug]/a/[attemptId]">["params"] }) {
  const { slug, attemptId } = await params;
  const user = await requireUser(["student"]);
  const view = await getAttemptView(user.id, attemptId).catch((e) => {
    if (e instanceof AttemptError) notFound();
    throw e;
  });
  if (view.slug !== slug) notFound();
  if (view.status !== "in_progress") {
    return (
      <main className="mx-auto w-full max-w-[44rem] px-5 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-ink-pool">Эта попытка уже сдана</h1>
        <Link href={`/m/${slug}`} className="btn-ink mt-6">
          К модулю
        </Link>
      </main>
    );
  }
  return <ModulePlayer view={view} />;
}
