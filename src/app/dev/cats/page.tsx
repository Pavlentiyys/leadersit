import { notFound } from "next/navigation";
import { DevCats } from "./dev-cats";

// Development-only QA page for the voxel cat generator (no database needed).
export default function DevCatsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 py-10 sm:px-8 lg:px-12">
      <h1 className="font-display text-4xl font-bold text-ink-pool">Воксельные коты</h1>
      <p className="mt-2 text-ink-soft">Состав сценариев и конструктор своего кота. Страница только для разработки.</p>
      <DevCats />
    </main>
  );
}
