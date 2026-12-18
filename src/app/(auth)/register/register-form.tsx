"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { registerAction, type RegisterState } from "@/actions/register";
import { PD_CONSENT_TEXT } from "@/content/legal-text";
import { Field, FormAlert, SubmitButton } from "@/components/ui/form";
import { PASSWORD_HINT, PASSWORD_MIN } from "@/lib/password";

export function RegisterForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<RegisterState, FormData>(registerAction, null);
  const form = useRef<HTMLFormElement>(null);
  // after a rejected submit, take the student to the first thing to fix instead of leaving
  // them at the button with the message somewhere above the fold
  useEffect(() => {
    if (!state || state.ok) return;
    const bad = form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    if (!bad) return;
    bad.scrollIntoView({ block: "center", behavior: "smooth" });
    if (bad.matches("input, select, textarea")) bad.focus({ preventScroll: true });
  }, [state]);

  if (state?.ok) {
    return (
      <div className="flex flex-col gap-3">
        <FormAlert tone="ok">Почти готово! Мы отправили письмо для подтверждения почты.</FormAlert>
        <p className="text-ink-soft">Открой письмо и перейди по ссылке — после этого можно войти.</p>
        <Link href="/login" className="font-semibold underline">
          Ко входу
        </Link>
      </div>
    );
  }

  const fieldErrors: Record<string, string> =
    state && !state.ok ? ("fieldErrors" in state ? state.fieldErrors : state.field ? { [state.field]: state.message } : {}) : {};
  const formError = state && !state.ok && !("fieldErrors" in state) && !state.field ? state.message : null;

  // A form `action` makes React reset the form after every submit, so a wrong code or a taken
  // nickname would wipe everything typed (password and consent too). With JS on, dispatch from
  // onSubmit instead: no reset. Without JS the plain `action` still posts the form.
  function keepFields(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form ref={form} action={action} onSubmit={keepFields} className="flex flex-col gap-4" noValidate>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <Field label="Код группы" name="inviteCode" defaultValue={params.get("code") ?? ""} autoComplete="off" error={fieldErrors.inviteCode} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Имя" name="firstName" autoComplete="given-name" error={fieldErrors.firstName} required />
        <Field label="Фамилия" name="lastName" autoComplete="family-name" error={fieldErrors.lastName} required />
      </div>
      <Field label="Ник для рейтинга" name="nickname" autoComplete="nickname" hint="3-24 символа: буквы, цифры, _ или -. Его видят одногруппники вместо имени" error={fieldErrors.nickname} required />
      <Field label="Почта" name="email" type="email" autoComplete="email" error={fieldErrors.email} required />
      <Field label="Пароль" name="password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} error={fieldErrors.password} required minLength={PASSWORD_MIN} />
      {/* the consent text sits outside the <label>: a <summary> inside a label is interactive content in a
          label, and the whole text would become the checkbox's accessible name */}
      <div className="flex flex-col gap-1 text-sm">
        <label className="flex items-start gap-3">
          <input type="checkbox" name="consent" className="mt-0.5 size-5 shrink-0 accent-[var(--ink-pool)]" aria-describedby="consent-text" />
          <span>Согласен(на) на обработку персональных данных.</span>
        </label>
        <details className="ml-8 text-ink-soft">
          <summary className="cursor-pointer underline">Текст согласия</summary>
          <p id="consent-text" className="mt-1">
            {PD_CONSENT_TEXT}
          </p>
        </details>
      </div>
      {fieldErrors.consent ? <p className="-mt-2 text-sm text-danger">{fieldErrors.consent}</p> : null}
      <SubmitButton pending={pending}>Создать аккаунт</SubmitButton>
      <p className="text-center text-sm text-ink-soft">
        Уже есть аккаунт?{" "}
        <Link href="/login" className="font-semibold text-ink-pool underline">
          Войти
        </Link>
      </p>
    </form>
  );
}
