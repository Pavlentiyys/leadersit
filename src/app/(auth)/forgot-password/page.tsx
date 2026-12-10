"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthCard, Field, FormAlert, SubmitButton } from "@/components/ui/form";
import { authClient } from "@/lib/auth-client";
import { useHydrated } from "@/lib/use-hydrated";

export default function ForgotPasswordPage() {
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim().toLowerCase();
    setPending(true);
    await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setPending(false);
    // Same message whether or not the account exists (no account enumeration).
    setSent(true);
  }

  return (
    <AuthCard title="Восстановление пароля" subtitle="Пришлём ссылку для сброса на почту.">
      {sent ? (
        <div className="flex flex-col gap-3">
          <FormAlert tone="ok">Если такой аккаунт есть, письмо уже в пути.</FormAlert>
          <Link href="/login" className="font-semibold underline">
            Ко входу
          </Link>
        </div>
      ) : (
        <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label="Почта" name="email" type="email" autoComplete="email" required />
          <SubmitButton pending={pending} disabled={!hydrated}>Отправить ссылку</SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}
