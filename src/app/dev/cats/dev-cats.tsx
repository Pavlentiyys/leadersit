"use client";
import dynamic from "next/dynamic";

const CastLineup = dynamic(() => import("@/components/three/cast-lineup").then((m) => m.CastLineup), {
  ssr: false,
  loading: () => <div className="h-[28rem] animate-pulse rounded-[var(--radius-sheet)] bg-bath" />,
});
const CatCreator = dynamic(() => import("@/components/three/cat-creator").then((m) => m.CatCreator), { ssr: false });

export function DevCats() {
  return (
    <div className="mt-8 flex flex-col gap-14">
      <CastLineup />
      <section>
        <h2 className="font-display text-3xl font-bold text-ink-pool">Собери своего кота</h2>
        <div className="mt-6">
          <CatCreator onSave={(spec) => console.log("save", spec)} />
        </div>
      </section>
    </div>
  );
}
