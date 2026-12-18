import { CheckCircle, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { InputHTMLAttributes, ReactNode } from "react";
import { TuxedoCat, Wordmark } from "@/components/brand";
import { AuthBath } from "./auth-bath";

/** Auth screens: a marbled sheet on one side (a strip on phones), the single task on paper. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-[100dvh] grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:grid-rows-1">
      <div className="relative h-36 overflow-hidden sm:h-44 lg:h-auto">
        <AuthBath />
        <TuxedoCat className="absolute bottom-0 left-6 hidden w-36 drop-shadow-[0_8px_14px_rgba(27,43,102,0.35)] lg:block" />
      </div>
      <div className="flex flex-col px-5 pt-5 pb-8 sm:px-10 lg:px-16 lg:py-10">
        <Link href="/" aria-label="CatHead — на главную" className="self-start">
          <Wordmark />
        </Link>
        <div className="flex flex-col pt-8 pb-6 lg:flex-1 lg:justify-center lg:py-10">
          <div className="w-full max-w-[28rem]">
            <h1 className="marble-text font-display text-[clamp(2.2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.02em] text-balance">{title}</h1>
            {subtitle ? <p className="mt-3 text-lg text-ink-soft">{subtitle}</p> : null}
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </div>
    </main>
  );
}

export function Field({
  label,
  name,
  error,
  hint,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; error?: string; hint?: string }) {
  const id = `f-${name}`;
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <span className="field-wrap">
        <input
          id={id}
          name={name}
          placeholder=" "
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`field ${className}`}
          {...props}
        />
        <span className="field-ring" aria-hidden="true" />
      </span>
      {error ? (
        <p id={`${id}-err`} className="flex items-center gap-1.5 text-sm font-medium text-danger">
          <WarningCircle size={16} weight="fill" className="shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, pending, disabled }: { children: ReactNode; pending?: boolean; disabled?: boolean }) {
  return (
    <button type="submit" disabled={pending || disabled} aria-busy={pending || undefined} className="btn-ink mt-2 w-full">
      {pending ? "Секунду…" : children}
    </button>
  );
}

export function FormAlert({ tone = "error", children }: { tone?: "error" | "ok"; children: ReactNode }) {
  const Icon = tone === "error" ? WarningCircle : CheckCircle;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-2xl border-[1.5px] px-4 py-3 text-[0.95rem] leading-snug ${
        tone === "error" ? "border-danger/40 bg-danger/6 text-danger" : "border-ok/40 bg-ok/8 text-ink"
      }`}
    >
      <Icon size={20} weight="fill" className={`mt-px shrink-0 ${tone === "error" ? "" : "text-ok"}`} />
      <div>{children}</div>
    </div>
  );
}
