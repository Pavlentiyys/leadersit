"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser, AuthError } from "@/server/dal/session";
import { addComment, chatMessages, createTask, moveTask, postMessage, taskDetails, TASK_STATUSES, updateTask } from "@/server/services/board";
import { removeFile } from "@/server/services/files";
import { submitReview } from "@/server/services/peer";
import { cancelSprint, closeSprint, createSprint, saveCeremonies, savePlanning, setSprintTask, startSprint } from "@/server/services/sprints";
import { addPoints } from "@/server/services/teacher";
import { createTeam, decideRequest, joinByInvite, joinTeam, leaveTeam, resetInviteLink, TeamError, withdrawRequest, type Actor } from "@/server/services/teams";
import type { Role } from "@/server/auth";

type R<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(roles: Role[], fn: (a: Actor) => Promise<T>, revalidate?: string): Promise<R<T>> {
  try {
    const u = await assertUser(roles);
    const data = await fn({ id: u.id, role: u.role as Role });
    if (revalidate) revalidatePath(revalidate);
    return { ok: true, data };
  } catch (e) {
    if (e instanceof TeamError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Проверь поля" };
    if (e instanceof AuthError) return { ok: false, error: "Сессия истекла — войди заново" };
    throw e;
  }
}

const id = z.string().min(1).max(64);

export const createTeamAction = async (name: string) => run(["student"], (a) => createTeam(a, z.string().max(60).parse(name)).then(() => null), "/team");
export const joinTeamAction = async (teamId: string) => run(["student"], (a) => joinTeam(a, id.parse(teamId)).then(() => null), "/team");
export const decideAction = async (requestId: string, approve: boolean) =>
  run(["student", "teacher", "admin"], (a) => decideRequest(a, id.parse(requestId), approve).then((r) => ({ status: r.status, reasons: r.check.reasons })), "/team");
export const withdrawRequestAction = async (teamId: string) => run(["student"], (a) => withdrawRequest(a, id.parse(teamId)), "/team");
export const leaveTeamAction = async () => run(["student"], (a) => leaveTeam(a).then(() => null), "/team");
/* invite link: a classmate who opens it joins at once; the leader can reset it */
export const joinByInviteAction = async (token: string) => run(["student"], (a) => joinByInvite(a, z.string().max(64).parse(token)).then(() => null), "/team");
export const resetInviteAction = async () => run(["student"], (a) => resetInviteLink(a), "/team");

export const createTaskAction = async (teamId: string, input: unknown) => run(["student"], (a) => createTask(a, id.parse(teamId), input).then(() => null), "/team");
export const moveTaskAction = async (taskId: string, to: string) =>
  run(["student"], (a) => moveTask(a, id.parse(taskId), z.enum(TASK_STATUSES).parse(to)).then(() => null), "/team");
export const updateTaskAction = async (taskId: string, input: unknown) => run(["student"], (a) => updateTask(a, id.parse(taskId), input).then(() => null), "/team");
export const taskDetailsAction = async (taskId: string) => run(["student", "teacher", "admin"], (a) => taskDetails(a, id.parse(taskId)));
export const commentAction = async (taskId: string, body: string) => run(["student"], (a) => addComment(a, id.parse(taskId), z.string().parse(body)));

/* FR-13: sprints and ceremonies */
export const createSprintAction = async (teamId: string, input: unknown, taskIds: unknown) => run(["student"], (a) => createSprint(a, id.parse(teamId), input, taskIds).then(() => null), "/team");
export const savePlanningAction = async (sprintId: string, input: unknown) => run(["student"], (a) => savePlanning(a, id.parse(sprintId), input).then(() => null), "/team");
export const sprintTaskAction = async (sprintId: string, taskId: string, on: boolean) => run(["student"], (a) => setSprintTask(a, id.parse(sprintId), id.parse(taskId), z.boolean().parse(on)), "/team");
export const startSprintAction = async (sprintId: string) => run(["student"], (a) => startSprint(a, id.parse(sprintId)).then(() => null), "/team");
export const saveCeremoniesAction = async (sprintId: string, input: unknown) => run(["student"], (a) => saveCeremonies(a, id.parse(sprintId), input).then(() => null), "/team");
export const closeSprintAction = async (sprintId: string, input: unknown) => run(["student"], (a) => closeSprint(a, id.parse(sprintId), input).then(() => null), "/team");
export const cancelSprintAction = async (sprintId: string) => run(["student"], (a) => cancelSprint(a, id.parse(sprintId)), "/team");

export const chatAction = async (teamId: string, afterIso?: string) =>
  run(["student", "teacher", "admin"], (a) => chatMessages(a, id.parse(teamId), afterIso ? new Date(afterIso) : undefined));
export const postMessageAction = async (teamId: string, body: string) => run(["student"], (a) => postMessage(a, id.parse(teamId), z.string().parse(body)).then(() => null));

export const removeFileAction = async (fileId: string) => run(["student"], (a) => removeFile(a, id.parse(fileId)).then(() => null), "/team");
export const submitReviewAction = async (reviewId: string, input: unknown) => run(["student"], (a) => submitReview(a, z.uuid().parse(reviewId), input), "/reviews");

export const addPointsAction = async (studentId: string, points: number, reason: string) =>
  run(["teacher", "admin"], (a) => addPoints(a, id.parse(studentId), z.number().int().parse(points), z.string().parse(reason)).then((r) => ({ rating: r.rating })), "/teacher");
