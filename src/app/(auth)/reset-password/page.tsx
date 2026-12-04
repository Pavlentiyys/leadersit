import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/ui/form";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Новый пароль" };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Новый пароль">
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthCard>
  );
}
