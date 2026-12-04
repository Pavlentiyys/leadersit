import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/ui/form";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Регистрация" };

export default function RegisterPage() {
  return (
    <AuthCard title="Добро пожаловать в Котлид" subtitle="Код группы выдаёт преподаватель.">
      <Suspense>
        <RegisterForm />
      </Suspense>
    </AuthCard>
  );
}
