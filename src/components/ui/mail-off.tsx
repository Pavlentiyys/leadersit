import Link from "next/link";
import type { ReactNode } from "react";

/** Shown instead of a form that would end in an email, where no email can be sent (see src/server/env.ts). */
export function MailOffNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-lg text-ink">{children}</p>
      <Link href="/login" className="btn-ink self-start">
        Ко входу
      </Link>
    </div>
  );
}
