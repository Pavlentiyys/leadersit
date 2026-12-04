"use client";
import { useState } from "react";
import { BREEDS, BREED_IDS, catSpec, type BreedId, type CatSpec } from "@/lib/voxel/cat";
import { CatStage } from "./cat-stage";

const COATS: { id: string; label: string; coat?: CatSpec["coat"] }[] = [
  { id: "breed", label: "Как у породы" },
  { id: "ginger", label: "Рыжий", coat: { base: "#e07a35", secondary: "#a44f1c", belly: "#f6e3c8" } },
  { id: "smoke", label: "Дымчатый", coat: { base: "#6f7584", secondary: "#4d5260", belly: "#c9ccd4" } },
  { id: "night", label: "Чёрный", coat: { base: "#1d1b24", secondary: "#2b2833", belly: "#3a3644" } },
  { id: "cream", label: "Кремовый", coat: { base: "#ecd9b6", secondary: "#d5b98c", belly: "#f7efe0" } },
  { id: "choco", label: "Шоколад", coat: { base: "#6b4430", secondary: "#4a2d1e", belly: "#c9a487" } },
  { id: "snow", label: "Белый", coat: { base: "#f4f1ea", secondary: "#e1ddd3", belly: "#ffffff" } },
];

const EYES = [
  { id: "amber", label: "Янтарные", hex: "#e5a93b" },
  { id: "green", label: "Зелёные", hex: "#7fae3c" },
  { id: "blue", label: "Голубые", hex: "#3c6bb3" },
  { id: "copper", label: "Медные", hex: "#d1782a" },
];

const BREED_LABEL: Record<BreedId, string> = {
  kotlid: "Смокинг", mainecoon: "Мейн-кун", siamese: "Сиамская", british: "Британец", bengal: "Бенгал", sphynx: "Сфинкс", fold: "Вислоухая", persian: "Перс",
};

export function CatCreator({ initial, onSave, pending }: { initial?: CatSpec; onSave: (spec: CatSpec) => void; pending?: boolean }) {
  const [breed, setBreed] = useState<BreedId>(initial?.breed ?? "kotlid");
  const [coatId, setCoatId] = useState(() => COATS.find((c) => c.coat && c.coat.base === initial?.coat?.base)?.id ?? "breed");
  const [eyeId, setEyeId] = useState<string | null>(() => EYES.find((e) => e.hex === initial?.eyes)?.id ?? null);
  const [hop, setHop] = useState(0);

  const coat = COATS.find((c) => c.id === coatId)?.coat;
  const eyes = EYES.find((e) => e.id === eyeId)?.hex;
  const spec = catSpec.parse({ breed, ...(coat ? { coat } : {}), ...(eyes ? { eyes } : {}) });
  const change = (fn: () => void) => {
    fn();
    setHop((h) => h + 1);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
      <CatStage spec={spec} hop={hop} emotion="happy" label="Твой кот — превью. Потяни, чтобы повернуть" className="aspect-square w-full overflow-hidden rounded-[28px] bg-bath shadow-sheet" />
      <div className="flex flex-col gap-7">
        <fieldset>
          <legend className="font-display text-xl font-bold text-ink">Порода</legend>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BREED_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={breed === id}
                onClick={() => change(() => setBreed(id))}
                className={`flex h-12 items-center gap-2 rounded-2xl border-[1.5px] px-3 text-left text-[0.95rem] font-semibold transition-colors ${
                  breed === id ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/20 bg-white/60 text-ink hover:border-ink-pool/50"
                }`}
              >
                <span className="size-4 shrink-0 rounded-full border border-ink-pool/20" style={{ background: BREEDS[id].colors.base }} />
                {BREED_LABEL[id]}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="font-display text-xl font-bold text-ink">Окрас</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {COATS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={coatId === c.id}
                onClick={() => change(() => setCoatId(c.id))}
                className={`flex h-11 items-center gap-2 rounded-full border-[1.5px] pr-4 pl-1.5 text-sm font-semibold ${
                  coatId === c.id ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/20 text-ink hover:border-ink-pool/50"
                }`}
              >
                <span className="flex size-8 overflow-hidden rounded-full border border-ink-pool/15">
                  {(c.coat ? [c.coat.base, c.coat.secondary, c.coat.belly] : [BREEDS[breed].colors.base, BREEDS[breed].colors.secondary, BREEDS[breed].colors.belly]).map((h) => (
                    <span key={h} className="h-full flex-1" style={{ background: h }} />
                  ))}
                </span>
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="font-display text-xl font-bold text-ink">Глаза</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {EYES.map((e) => (
              <button
                key={e.id}
                type="button"
                aria-pressed={eyeId === e.id}
                onClick={() => change(() => setEyeId(eyeId === e.id ? null : e.id))}
                className={`flex h-11 items-center gap-2 rounded-full border-[1.5px] pr-4 pl-1.5 text-sm font-semibold ${
                  eyeId === e.id ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/20 text-ink hover:border-ink-pool/50"
                }`}
              >
                <span className="grid size-8 place-items-center rounded-full" style={{ background: e.hex }}>
                  <span className="h-4 w-1.5 rounded-full bg-rinse" />
                </span>
                {e.label}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="button" disabled={pending} onClick={() => onSave(spec)} className="btn-ink self-start">
          {pending ? "Сохраняем…" : "Это мой кот"}
        </button>
      </div>
    </div>
  );
}
