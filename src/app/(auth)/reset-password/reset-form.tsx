"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";
import { authClient } from "@/lib/auth-client";
import { useHydrated } from "@/lib/use-hydrated";
import { PASSWORD_HINT, PASSWORD_MIN } from "@/lib/password";

export function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token");
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();
  const [error, setError] = useState<string | null>(null);

  if (!token || params.get("error")) {
    return (
      <div className="flex flex-col gap-3">
        <FormAlert>Ссылка недействительна или устарела.</FormAlert>
        <Link href="/forgot-password" className="font-semibold underline">
          Запросить новую
        </Link>
      </div>
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const newPassword = String(form.get("password") ?? "");
    if (newPassword.length < PASSWORD_MIN) return setError(PASSWORD_HINT);
    if (newPassword !== form.get("password2")) return setError("Пароли не совпадают");
    setPending(true);
    const { error } = await authClient.resetPassword({ newPassword, token: token! });
    setPending(false);
    if (error) return setError("Ссылка устарела — запроси новую");
    router.replace("/login?reset=1");
  }

  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4">
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field label="Новый пароль" name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} required />
      <Field label="Повтори пароль" name="password2" type="password" autoComplete="new-password" required />
      <SubmitButton pending={pending} disabled={!hydrated}>Сохранить</SubmitButton>
    </form>
  );
}
