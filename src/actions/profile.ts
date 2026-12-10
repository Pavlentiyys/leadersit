"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ProfileInput } from "@/domain/profile";
import { assertUser, AuthError } from "@/server/dal/session";
import { updateProfile } from "@/server/services/profile";
import { TeamError } from "@/server/services/teams";
import type { Role } from "@/server/auth";

export type SaveProfileResult = { ok: true; saved: ProfileInput } | { ok: false; error: string; field?: keyof ProfileInput };

/** TC-01: saves the student's own profile. The id always comes from the session, never the client. */
export async function saveProfileAction(input: unknown): Promise<SaveProfileResult> {
  try {
    const u = await assertUser(["student"]);
    const saved = await updateProfile({ id: u.id, role: u.role as Role }, input);
    revalidatePath("/profile");
    revalidatePath(`/u/${u.nickname}`);
    return { ok: true, saved };
  } catch (e) {
    if (e instanceof z.ZodError) {
      const issue = e.issues[0];
      const field = issue?.path[0];
      return { ok: false, error: issue?.message ?? "Проверь поля", field: typeof field === "string" ? (field as keyof ProfileInput) : undefined };
    }
    if (e instanceof TeamError) return { ok: false, error: e.message };
    if (e instanceof AuthError) return { ok: false, error: "Сессия истекла — войди заново" };
    throw e;
  }
}
