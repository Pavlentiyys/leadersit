"use client";
import { SignOut } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

/** `compact`: an icon pill on phones (the student HUD is tight at 390px), the word from `sm` up. */
export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={compact ? "btn-line btn-line-compact" : "btn-line h-11 px-5"}
      onClick={async () => {
        await authClient.signOut();
        router.replace("/login");
        router.refresh();
      }}
    >
      {compact ? (
        <>
          <SignOut size={20} weight="bold" aria-hidden="true" className="sm:hidden" />
          <span className="sr-only sm:not-sr-only">Выйти</span>
        </>
      ) : (
        "Выйти"
      )}
    </button>
  );
}
