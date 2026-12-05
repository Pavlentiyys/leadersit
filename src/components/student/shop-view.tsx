"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { buySkinAction, equipSkinAction, unequipSlotAction } from "@/actions/shop";
import { AccessoryIcon, Coin, RarityChip } from "@/components/cosmetics";
import { SLOT_LABEL } from "@/domain/cosmetics";
import { plural } from "@/lib/plural";
import { play, type SoundName } from "@/lib/sound";
import { ACCESSORIES, ACCESSORY_SLOTS, type AccessoryKey, type Loadout } from "@/lib/voxel/accessories";
import type { CatSpec } from "@/lib/voxel/cat";
import type { ShopItem } from "@/server/services/shop";
import { CatPreview } from "./cat-preview";

const coins = (n: number) => `${n} ${plural(n, "монета", "монеты", "монет")}`;
/** «купить за 1 монету / 2 монеты / 5 монет» */
const coinsAcc = (n: number) => `${n} ${plural(n, "монету", "монеты", "монет")}`;
/** «не хватает 1 монеты / 2 монет / 5 монет» */
const coinsShort = (n: number) => `${n} ${plural(n, "монеты", "монет", "монет")}`;

export function ShopView({ cat, items, coins: balance, loadout }: { cat: CatSpec; items: ShopItem[]; coins: number; loadout: Loadout }) {
  const [tryOn, setTryOn] = useState<AccessoryKey | null>(null);
  const [confirm, setConfirm] = useState<AccessoryKey | null>(null);
  const [hop, setHop] = useState(0);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const preview: Loadout = tryOn ? { ...loadout, [ACCESSORIES[tryOn].slot]: tryOn } : loadout;
  const act = (fn: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>, success: string, sound: SoundName = "choice") =>
    start(async () => {
      const r = await fn();
      setConfirm(null);
      if (r.ok) {
        play(sound);
        setNote({ ok: true, text: success });
        setHop((h) => h + 1);
      } else {
        play("error");
        setNote({ ok: false, text: r.error });
      }
    });

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-12">
      {/* the fitting room: sticky on phones too, so a try-on is visible from any card */}
      <section aria-label="Примерочная" className="sticky top-16 z-10 -mx-5 bg-paper/95 px-5 pt-2 pb-3 backdrop-blur-[3px] sm:mx-0 sm:px-0 lg:top-24 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="flex items-stretch gap-4 lg:flex-col">
          <CatPreview cat={cat} loadout={preview} hop={hop} className="aspect-square w-36 shrink-0 rounded-[22px] shadow-sheet sm:w-48 lg:w-full lg:rounded-[28px]" />
          <div className="flex min-w-0 flex-col justify-center gap-2">
            <p className="flex items-center gap-2 font-display text-2xl font-bold text-ink-pool tnum" aria-live="polite">
              <Coin className="size-6" />
              <span>
                <span className="sr-only">У тебя </span>
                {coins(balance)}
              </span>
            </p>
            {tryOn ? (
              <p className="text-ink">
                Примеряешь: <span className="font-semibold">{ACCESSORIES[tryOn].title}</span>.{" "}
                <button type="button" className="font-semibold text-ink-pool underline" onClick={() => setTryOn(null)}>
                  Снять примерку
                </button>
              </p>
            ) : (
              <p className="text-ink-soft">Нажми «Примерить» у любой вещи — кот наденет её здесь.</p>
            )}
            <Link href="/wardrobe" className="text-sm font-semibold text-ink-pool underline">
              Гардероб и достижения
            </Link>
          </div>
        </div>
        {note ? (
          <p role={note.ok ? "status" : "alert"} className={`mt-3 rounded-2xl px-4 py-2 text-sm font-semibold ${note.ok ? "bg-ok/10 text-ok" : "bg-danger/10 text-danger"}`}>
            {note.text}
          </p>
        ) : null}
      </section>

      <div className="flex flex-col gap-10">
        {ACCESSORY_SLOTS.map((slot) => {
          const list = items.filter((i) => i.slot === slot);
          if (!list.length) return null;
          return (
            <section key={slot} aria-labelledby={`slot-${slot}`}>
              <h2 id={`slot-${slot}`} className="font-display text-2xl font-bold text-ink-pool">
                {SLOT_LABEL[slot]}
              </h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {list.map((item) => (
                  <ShopCard
                    key={item.code}
                    item={item}
                    balance={balance}
                    tryingOn={tryOn === item.code}
                    confirming={confirm === item.code}
                    pending={pending}
                    onTry={() => setTryOn(tryOn === item.code ? null : item.code)}
                    onAskBuy={() => setConfirm(item.code)}
                    onCancel={() => setConfirm(null)}
                    onBuy={() =>
                      act(() => buySkinAction(item.code), `«${item.title}» теперь твоя вещь. Надень её здесь или в гардеробе.`, "coin")
                    }
                    onEquip={() => {
                      setTryOn(null);
                      act(() => equipSkinAction(item.code), `Надето: «${item.title}».`);
                    }}
                    onUnequip={() => act(() => unequipSlotAction(item.slot), `Снято: «${item.title}».`)}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function ShopCard({
  item,
  balance,
  tryingOn,
  confirming,
  pending,
  onTry,
  onAskBuy,
  onCancel,
  onBuy,
  onEquip,
  onUnequip,
}: {
  item: ShopItem;
  balance: number;
  tryingOn: boolean;
  confirming: boolean;
  pending: boolean;
  onTry: () => void;
  onAskBuy: () => void;
  onCancel: () => void;
  onBuy: () => void;
  onEquip: () => void;
  onUnequip: () => void;
}) {
  const short = item.priceCoins !== null && !item.owned ? Math.max(0, item.priceCoins - balance) : 0;
  const titleId = `item-${item.code}`;
  return (
    <li
      aria-labelledby={titleId}
      data-owned={item.owned ? "" : undefined}
      className={`flex flex-col gap-3 rounded-[var(--radius-sheet)] p-4 shadow-sheet ${tryingOn ? "bg-paper ring-2 ring-coral" : "bg-paper"}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-bath">
          <AccessoryIcon code={item.code} size={52} />
        </span>
        <div className="min-w-0">
          <h3 id={titleId} className="font-display text-xl leading-tight font-bold text-ink">
            {item.title}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <RarityChip rarity={item.rarity} />
            {item.equipped ? <span className="rounded-full bg-ink-pool px-2.5 py-0.5 text-xs font-semibold text-on-ink">Надето</span> : null}
            {item.owned && !item.equipped ? <span className="rounded-full bg-ok/12 px-2.5 py-0.5 text-xs font-semibold text-ok">{item.source === "default" ? "Есть у всех" : "Твоё"}</span> : null}
          </div>
        </div>
      </div>

      {item.source === "shop" && !item.owned ? (
        <p className="flex items-center gap-2 font-semibold text-ink tnum">
          <Coin className="size-5" /> {coins(item.priceCoins ?? 0)}
          {short > 0 ? <span className="text-sm font-semibold text-danger">· Не хватает {coinsShort(short)}</span> : null}
        </p>
      ) : null}
      {item.source === "achievement" && !item.owned ? (
        <p className="text-sm text-ink-soft">
          Не продаётся. Выдаётся за достижение <span className="font-semibold text-ink">«{item.grantedBy?.title ?? "—"}»</span>
          {item.grantedBy?.description ? `: ${item.grantedBy.description.charAt(0).toLowerCase()}${item.grantedBy.description.slice(1)}` : "."}
        </p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-sm font-semibold text-ink">Купить за {coinsAcc(item.priceCoins ?? 0)}?</span>
            <button type="button" className="btn-ink h-10 px-4" disabled={pending} onClick={onBuy}>
              {pending ? "Покупаем…" : "Да, купить"}
            </button>
            <button type="button" className="btn-line h-10 px-4" disabled={pending} onClick={onCancel}>
              Отмена
            </button>
          </>
        ) : (
          <>
            {item.owned ? (
              item.equipped ? (
                <button type="button" className="btn-line h-10 px-4" disabled={pending} onClick={onUnequip} aria-label={`Снять «${item.title}»`}>
                  Снять
                </button>
              ) : (
                <button type="button" className="btn-ink h-10 px-4" disabled={pending} onClick={onEquip} aria-label={`Надеть «${item.title}»`}>
                  Надеть
                </button>
              )
            ) : item.source === "shop" ? (
              <button
                type="button"
                className="btn-ink h-10 px-4"
                disabled={pending || short > 0}
                onClick={onAskBuy}
                aria-label={`Купить «${item.title}» за ${coinsAcc(item.priceCoins ?? 0)}`}
              >
                Купить
              </button>
            ) : null}
            {!item.equipped ? (
              <button type="button" className="btn-line h-10 px-4" aria-pressed={tryingOn} onClick={onTry} aria-label={`Примерить «${item.title}»`}>
                {tryingOn ? "Снять примерку" : "Примерить"}
              </button>
            ) : null}
          </>
        )}
      </div>
    </li>
  );
}
