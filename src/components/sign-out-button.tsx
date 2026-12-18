"use client";
import { SignOut } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

/** `compact`: an icon pill where the student HUD is tight (phones, and lg next to the top nav), the word elsewhere. */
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
          <SignOut size={20} weight="bold" aria-hidden="true" className="sm:hidden lg:block xl:hidden" />
          <span className="sr-only sm:not-sr-only lg:sr-only xl:not-sr-only">Выйти</span>
        </>
      ) : (
        "Выйти"
      )}
    </button>
  );
}
