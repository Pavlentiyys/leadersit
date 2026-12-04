import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/ui/form";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Вход" };

export default function LoginPage() {
  return (
    <AuthCard title="Вход в Котлид" subtitle="Коты ждут своего лида.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
