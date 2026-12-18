import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/ui/form";
import { DEMO_LOGINS } from "@/lib/demo";
import { demoMode, mailEnabled } from "@/server/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Вход" };

export default function LoginPage() {
  return (
    <AuthCard title="Вход в CatHead" subtitle="Коты ждут своего лида.">
      <Suspense>
        <LoginForm demo={demoMode ? DEMO_LOGINS : []} canRegister={mailEnabled} />
      </Suspense>
    </AuthCard>
  );
}
