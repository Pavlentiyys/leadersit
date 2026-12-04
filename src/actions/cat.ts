"use server";
import { redirect } from "next/navigation";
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
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/map");
}
