"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";
import { authClient } from "@/lib/auth-client";
import { DEMO_PASSWORD } from "@/lib/demo";
import { useHydrated } from "@/lib/use-hydrated";

/** Only allow same-site relative redirects. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

type Demo = { label: string; email: string };

export function LoginForm({ demo, canRegister }: { demo: readonly Demo[]; canRegister: boolean }) {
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
    await signIn(String(form.get("email") ?? "").trim().toLowerCase(), String(form.get("password") ?? ""));
  }

  async function signIn(email: string, password: string) {
    setPending(true);
    setError(null);
    setUnverifiedEmail(null);
    const { error } = await authClient.signIn.email({ email, password });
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
      {canRegister ? (
        <div className="flex justify-between text-sm">
          <Link href="/forgot-password" className="underline">
            Забыл пароль?
          </Link>
          <Link href="/register" className="font-semibold underline">
            Регистрация
          </Link>
        </div>
      ) : null}
      {demo.length ? (
        <section aria-labelledby="demo-title" className="mt-2 rounded-[var(--radius-sheet)] bg-bath p-4">
          <h2 id="demo-title" className="font-semibold text-ink">
            Демо-стенд: войти сразу
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {demo.map((d) => (
              <li key={d.email}>
                <button type="button" className="btn-line btn-sm" disabled={pending || !hydrated} onClick={() => void signIn(d.email, DEMO_PASSWORD)}>
                  {d.label}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ink-soft">Все люди и переписка здесь вымышленные. Стенд общий: не вводи настоящие личные данные.</p>
        </section>
      ) : null}
    </form>
  );
}
