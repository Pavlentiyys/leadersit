"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Role } from "@/server/auth";
import { assertUser, AuthError } from "@/server/dal/session";
import {
  assignTeacher,
  createGroup,
  createTeacher,
  publishFromSource,
  renameGroup,
  resendTeacherInvite,
  setTeamThreshold,
  unassignTeacher,
} from "@/server/services/admin";
import { TeamError, type Actor } from "@/server/services/teams";

type R<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: (a: Actor) => Promise<T>): Promise<R<T>> {
  try {
    const u = await assertUser(["admin"]);
    const data = await fn({ id: u.id, role: u.role as Role });
    revalidatePath("/admin");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof TeamError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Проверьте поля" };
    if (e instanceof AuthError) return { ok: false, error: e.code === "FORBIDDEN" ? "Только для администратора" : "Сессия истекла — войдите заново" };
    throw e;
  }
}

const id = z.string().min(1).max(64);
const text = z.string().max(200);

export const createGroupAction = async (name: string) => run((a) => createGroup(a, text.parse(name)).then((g) => ({ id: g.id })));
export const renameGroupAction = async (groupId: string, name: string) => run((a) => renameGroup(a, id.parse(groupId), text.parse(name)).then(() => null));
export const createTeacherAction = async (name: string, email: string) =>
  run((a) => createTeacher(a, { name: text.parse(name), email: text.parse(email) }));
export const resendInviteAction = async (teacherId: string) => run((a) => resendTeacherInvite(a, id.parse(teacherId)));
export const assignTeacherAction = async (teacherId: string, groupId: string) => run((a) => assignTeacher(a, id.parse(teacherId), id.parse(groupId)));
export const unassignTeacherAction = async (teacherId: string, groupId: string) => run((a) => unassignTeacher(a, id.parse(teacherId), id.parse(groupId)));
export const publishFromSourceAction = async () => run((a) => publishFromSource(a));
export const setThresholdAction = async (value: number) => run((a) => setTeamThreshold(a, value));
