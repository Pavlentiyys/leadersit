"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { mailEnabled } from "@/server/env";
import { registerInput, registerStudent, type RegisterResult } from "@/server/services/registration";

export type RegisterState = RegisterResult | { ok: false; fieldErrors: Record<string, string>; message: string } | null;

export async function registerAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  if (!mailEnabled) return { ok: false, fieldErrors: {}, message: "Регистрация на этом стенде отключена" };
  const parsed = registerInput.safeParse({
    email: form.get("email"),
    password: form.get("password"),
    firstName: form.get("firstName"),
    lastName: form.get("lastName"),
    nickname: form.get("nickname"),
    inviteCode: form.get("inviteCode"),
    consent: form.get("consent") === "on",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return { ok: false, fieldErrors, message: "Проверь поля формы" };
  }
  const h = await headers();
  const result = await registerStudent(parsed.data, {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? undefined,
    userAgent: h.get("user-agent") ?? undefined,
  });
  if (!result.ok) return result;
  // Sign-up already opened the session; the home page sends a new student on to building a cat.
  redirect("/");
}
