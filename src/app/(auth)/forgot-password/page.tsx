import { AuthCard } from "@/components/ui/form";
import { MailOffNotice } from "@/components/ui/mail-off";
import { mailEnabled } from "@/server/env";
import { ForgotForm } from "./forgot-form";

export default function ForgotPasswordPage() {
  if (mailEnabled) return <ForgotForm />;
  return (
    <AuthCard title="Сброс пароля">
      <MailOffNotice>Пароль здесь не сбросить: это демо-стенд, он не отправляет письма. Войди в готовый аккаунт.</MailOffNotice>
    </AuthCard>
  );
}
