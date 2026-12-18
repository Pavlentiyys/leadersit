import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/ui/form";
import { MailOffNotice } from "@/components/ui/mail-off";
import { mailEnabled } from "@/server/env";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Регистрация" };

export default function RegisterPage() {
  return (
    <AuthCard title="Добро пожаловать в CatHead" subtitle={mailEnabled ? "Код группы выдаёт преподаватель." : undefined}>
      {mailEnabled ? (
        <Suspense>
          <RegisterForm />
        </Suspense>
      ) : (
        <MailOffNotice>Регистрация здесь отключена: это демо-стенд, он не отправляет письма. Войди в готовый аккаунт.</MailOffNotice>
      )}
    </AuthCard>
  );
}
