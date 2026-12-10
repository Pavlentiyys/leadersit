"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";
import { authClient } from "@/lib/auth-client";
import { useHydrated } from "@/lib/use-hydrated";

/** Only allow same-site relative redirects. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    setPending(true);
    setError(null);
    setUnverifiedEmail(null);
    const { error } = await authClient.signIn.email({ email, password: String(form.get("password") ?? "") });
    setPending(false);
    if (!error) {
      router.replace(safeNext(params.get("next")));
      router.refresh();
      return;
    }
    if (error.status === 403) {
      setUnverifiedEmail(email);
      return;
    }
    setError(error.status === 429 ? "Слишком много попыток. Подожди минуту." : "Неверная почта или пароль");
  }

  async function resend() {
    if (!unverifiedEmail) return;
    await authClient.sendVerificationEmail({ email: unverifiedEmail, callbackURL: "/" });
    setResent(true);
  }

  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4">
      {params.get("reset") === "1" ? <FormAlert tone="ok">Пароль изменён — войди с новым паролем.</FormAlert> : null}
      {error ? <FormAlert>{error}</FormAlert> : null}
      {unverifiedEmail ? (
        <FormAlert>
          Почта ещё не подтверждена.{" "}
          {resent ? (
            "Письмо отправлено повторно."
          ) : (
            <button type="button" onClick={resend} className="font-semibold underline">
              Отправить письмо ещё раз
            </button>
          )}
        </FormAlert>
      ) : null}
      <Field label="Почта" name="email" type="email" autoComplete="email" required />
      <Field label="Пароль" name="password" type="password" autoComplete="current-password" required />
      <SubmitButton pending={pending} disabled={!hydrated}>Войти</SubmitButton>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="underline">
          Забыл пароль?
        </Link>
        <Link href="/register" className="font-semibold underline">
          Регистрация
        </Link>
      </div>
    </form>
  );
}
