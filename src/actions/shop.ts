"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ACCESSORY_KEYS, ACCESSORY_SLOTS } from "@/lib/voxel/accessories";
import { assertUser, AuthError } from "@/server/dal/session";
import { buySkin, equipSkin, ShopError, unequipSlot } from "@/server/services/shop";

type R<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: (userId: string) => Promise<T>): Promise<R<T>> {
  try {
    const u = await assertUser(["student"]);
    const data = await fn(u.id);
    // the HUD coin counter lives in the student layout; shop and wardrobe read the same rows
    revalidatePath("/shop");
    revalidatePath("/wardrobe");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ShopError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: "Такого скина нет" };
    if (e instanceof AuthError) return { ok: false, error: "Сессия истекла — войди заново" };
    throw e;
  }
}

const skinCode = z.enum(ACCESSORY_KEYS as [string, ...string[]]);
const slot = z.enum(ACCESSORY_SLOTS);

export async function buySkinAction(code: string) {
  return run((uid) => buySkin(uid, skinCode.parse(code)));
}

export async function equipSkinAction(code: string) {
  return run((uid) => equipSkin(uid, skinCode.parse(code)));
}

export async function unequipSlotAction(s: string) {
  return run((uid) => unequipSlot(uid, slot.parse(s)));
}
