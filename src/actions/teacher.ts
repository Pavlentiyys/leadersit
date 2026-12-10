"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Role } from "@/server/auth";
import { assertUser, AuthError } from "@/server/dal/session";
import { setTaskLock, setTeamLock } from "@/server/services/locks";
import { closeRound, openRound } from "@/server/services/peer";
import { createInvite, revokeInvite, setSchedule } from "@/server/services/teacher";
import { TeamError } from "@/server/services/teams";

type R = { ok: true } | { ok: false; error: string };

async function run(fn: (a: { id: string; role: Role }) => Promise<unknown>): Promise<R> {
  try {
    const u = await assertUser(["teacher", "admin"]);
    await fn({ id: u.id, role: u.role as Role });
    revalidatePath("/teacher", "layout"); // the cabinet and every page under it
    return { ok: true };
  } catch (e) {
    if (e instanceof TeamError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Проверьте поля" };
    if (e instanceof AuthError) return { ok: false, error: "Сессия истекла" };
    throw e;
  }
}

const id = z.string().min(1).max(64);
/** "YYYY-MM-DDTHH:mm" from <input type="datetime-local">, interpreted as Moscow time. */
const mskDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .transform((s) => new Date(`${s}:00+03:00`))
  .nullable();

export const createInviteAction = async (groupId: string, maxUses: number, expires: string | null) =>
  run((a) => createInvite(a, id.parse(groupId), z.number().int().parse(maxUses), mskDate.parse(expires || null)));
export const revokeInviteAction = async (inviteId: string) => run((a) => revokeInvite(a, id.parse(inviteId)));
export const setScheduleAction = async (groupId: string, moduleId: string, opens: string | null, deadline: string | null) =>
  run((a) => setSchedule(a, id.parse(groupId), id.parse(moduleId), mskDate.parse(opens || null), mskDate.parse(deadline || null)));

/* ───────── FR-14: edit lock ───────── */

const why = z.string().max(200);
export const lockTeamAction = async (teamId: string, on: boolean, reason: string) => run((a) => setTeamLock(a, z.uuid().parse(teamId), z.boolean().parse(on), why.parse(reason)));
export const lockTaskAction = async (taskId: string, on: boolean, reason: string) => run((a) => setTaskLock(a, z.uuid().parse(taskId), z.boolean().parse(on), why.parse(reason)));

/* ───────── FR-12: peer-review ───────── */

export const openRoundAction = async (groupId: string, input: { title: string; scope: string; perStudent: number; anonymous: boolean; bonusPoints: number; deadline: string | null }) =>
  run((a) => openRound(a, z.uuid().parse(groupId), { ...input, deadlineAt: mskDate.parse(input.deadline || null) }));
export const closeRoundAction = async (roundId: string) => run((a) => closeRound(a, z.uuid().parse(roundId)));
