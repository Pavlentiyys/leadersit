"use server";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { assertUser } from "@/server/dal/session";
import { saveCat } from "@/server/services/cats";

export async function saveCatAction(spec: unknown, next = "/map") {
  const user = await assertUser(["student"]);
  try {
    await saveCat(user.id, spec);
  } catch (e) {
    if (e instanceof ZodError) return { ok: false as const, error: "Такого кота не бывает — выбери из списка" };
    throw e;
  }
  // Until now /map, /shop and /wardrobe answered «no cat yet → /onboarding/cat», and the browser's router
  // remembers that: a soft redirect from here was served that remembered answer and led straight back
  // (revalidatePath alone did not clear it). The client therefore leaves with a full page load.
  revalidatePath("/", "layout");
  return { ok: true as const, next: next.startsWith("/") && !next.startsWith("//") ? next : "/map" };
}
