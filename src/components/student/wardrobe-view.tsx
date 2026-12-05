"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { equipSkinAction, unequipSlotAction } from "@/actions/shop";
import { AccessoryIcon } from "@/components/cosmetics";
import { SLOT_LABEL } from "@/domain/cosmetics";
import { ACCESSORY_SLOTS, type AccessorySlot, type Loadout } from "@/lib/voxel/accessories";
import type { CatSpec } from "@/lib/voxel/cat";
import type { ShopItem } from "@/server/services/shop";
import { CatPreview } from "./cat-preview";
import { play } from "@/lib/sound";

export function WardrobeView({ cat, owned, loadout: saved }: { cat: CatSpec; owned: ShopItem[]; loadout: Loadout }) {
  // optimistic: the cat changes clothes at once, the server confirms (or we roll back)
  const [loadout, setLoadout] = useState<Loadout>(saved);
  const [hop, setHop] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [savedOnce, setSavedOnce] = useState(false);
  const [pending, start] = useTransition();

  const choose = (slot: AccessorySlot, item: ShopItem | null) => {
    const before = loadout;
    const next = { ...loadout };
    if (item) next[slot] = item.code;
    else delete next[slot];
    setLoadout(next);
    setHop((h) => h + 1);
    setError(null);
    play("choice"); // optimistic, like the preview
    start(async () => {
      const r = item ? await equipSkinAction(item.code) : await unequipSlotAction(slot);
      if (r.ok) {
        setLoadout(r.data);
        setSavedOnce(true);
      } else {
        setLoadout(before);
        setError(r.error);
        play("error");
      }
    });
  };

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-12">
      <div className="flex flex-col gap-3 lg:sticky lg:top-24">
        <CatPreview cat={cat} loadout={loadout} hop={hop} className="aspect-square w-full max-w-md rounded-[28px] shadow-sheet lg:max-w-none" />
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold">
          <Link href="/onboarding/cat" className="text-ink-pool underline">
            Сменить породу и окрас
          </Link>
          <Link href="/shop" className="text-ink-pool underline">
            В магазин
          </Link>
        </div>
        <p role="status" className="min-h-5 text-sm font-semibold text-ink-soft">
          {pending ? "Сохраняем…" : savedOnce && !error ? "Сохранено — так кот и будет выглядеть" : ""}
        </p>
        {error ? (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-6" aria-busy={pending}>
        {ACCESSORY_SLOTS.map((slot) => {
          const list = owned.filter((i) => i.slot === slot);
          const current = loadout[slot] ?? null;
          return (
            <fieldset key={slot} className="rounded-[var(--radius-sheet)] bg-paper p-4 shadow-sheet sm:p-5">
              <legend className="sr-only">{SLOT_LABEL[slot]}</legend>
              <p aria-hidden="true" className="font-display text-xl font-bold text-ink">
                {SLOT_LABEL[slot]}
              </p>
              {list.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={current === null}
                    onClick={() => current !== null && choose(slot, null)}
                    className={`h-14 rounded-2xl border-[1.5px] px-4 text-sm font-semibold transition-colors ${current === null ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/20 text-ink hover:border-ink-pool/50"}`}
                  >
                    Ничего
                  </button>
                  {list.map((item) => {
                    const on = current === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        aria-pressed={on}
                        onClick={() => !on && choose(slot, item)}
                        className={`flex h-14 items-center gap-2 rounded-2xl border-[1.5px] pr-4 pl-1.5 text-sm font-semibold transition-colors ${on ? "border-ink-pool bg-ink-pool text-on-ink" : "border-ink-pool/20 bg-white/50 text-ink hover:border-ink-pool/50"}`}
                      >
                        <span className="grid size-11 place-items-center rounded-xl bg-bath">
                          <AccessoryIcon code={item.code} size={36} />
                        </span>
                        {item.title}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 text-ink-soft">
                  Пока пусто.{" "}
                  <Link href="/shop" className="font-semibold text-ink-pool underline">
                    Загляни в магазин
                  </Link>
                </p>
              )}
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}
