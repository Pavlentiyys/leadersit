import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { PD_CONSENT_TEXT, PD_POLICY_VERSION } from "@/content/legal-text";

export const metadata: Metadata = { title: "Обработка персональных данных" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[44rem] px-5 py-8 sm:px-8 sm:py-12">
      <Link href="/" aria-label="CatHead — на главную">
        <Wordmark />
      </Link>
      <h1 className="mt-12 font-display text-[clamp(2.2rem,5vw,3.2rem)] leading-[1.02] font-extrabold tracking-[-0.02em] text-balance text-ink-pool">
        Обработка персональных данных
      </h1>
      <p className="mt-4 rounded-2xl border-[1.5px] border-saffron/70 bg-saffron/12 px-4 py-3 text-[0.95rem] text-ink">
        Черновик ({PD_POLICY_VERSION}). Окончательный текст утверждает университет как оператор персональных данных.
      </p>
      <div className="mt-8 flex flex-col gap-5 text-[1.075rem] leading-[1.7] text-ink">
        <h2 className="mt-2 font-display text-2xl font-bold text-ink-pool">Текст согласия</h2>
        <p>{PD_CONSENT_TEXT}</p>
        <h2 className="mt-4 font-display text-2xl font-bold text-ink-pool">Что мы храним</h2>
        <ul className="list-disc space-y-2 pl-6 marker:text-coral">
          <li>Почту, имя и фамилию — для входа и ведомости преподавателя.</li>
          <li>Ник и воксельного кота — только они видны другим студентам в рейтинге.</li>
          <li>Результаты модулей и действия в команде — для оценки по курсу.</li>
        </ul>
        <h2 className="mt-4 font-display text-2xl font-bold text-ink-pool">Где</h2>
        <p>На серверах в Российской Федерации. Мы не подключаем внешние сервисы аналитики и не загружаем шрифты или скрипты со сторонних серверов.</p>
        <h2 className="mt-4 font-display text-2xl font-bold text-ink-pool">Отзыв согласия</h2>
        <p>Отозвать согласие можно в настройках профиля. Результаты, нужные для итоговой ведомости, хранятся в обезличенном виде в сроки, установленные университетом.</p>
      </div>
    </main>
  );
}
