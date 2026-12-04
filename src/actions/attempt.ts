"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { quizAnswer } from "@/domain/quiz";
import { widgetAnswer } from "@/domain/widgets";
import { assertUser, AuthError } from "@/server/dal/session";
import {
  answerTheoryQuestion,
  answerWidget,
  AttemptError,
  chooseScenario,
  markTheorySeen,
  startOrResume,
  submitAttempt,
} from "@/server/services/attempts";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function guarded<T>(fn: (userId: string) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await assertUser(["student"]);
    return { ok: true, data: await fn(user.id) };
  } catch (e) {
    if (e instanceof AttemptError) return { ok: false, error: e.message };
    if (e instanceof AuthError) return { ok: false, error: "Сессия истекла — войди заново" };
    if (e instanceof z.ZodError) return { ok: false, error: "Некорректные данные" };
    throw e;
  }
}

const id = z.string().min(1).max(64);

export async function startAttemptAction(slug: string) {
  const user = await assertUser(["student"]);
  const attemptId = await startOrResume(user.id, z.string().regex(/^[a-z0-9-]+$/).parse(slug));
  redirect(`/m/${slug}/a/${attemptId}`);
}

export async function markSeenAction(attemptId: string, blockIds: string[]) {
  return guarded((uid) => markTheorySeen(uid, id.parse(attemptId), z.array(id).max(50).parse(blockIds)));
}

export async function answerQuestionAction(attemptId: string, blockId: string, optionId: string) {
  return guarded((uid) => answerTheoryQuestion(uid, id.parse(attemptId), id.parse(blockId), id.parse(optionId)));
}

export async function answerWidgetAction(attemptId: string, blockId: string, answer: unknown) {
  return guarded((uid) => answerWidget(uid, id.parse(attemptId), id.parse(blockId), widgetAnswer.parse(answer)));
}

export async function chooseAction(attemptId: string, action: string) {
  return guarded((uid) => chooseScenario(uid, id.parse(attemptId), id.parse(action)));
}

export async function submitAction(attemptId: string, answers: unknown) {
  return guarded((uid) => submitAttempt(uid, id.parse(attemptId), z.record(id, quizAnswer).parse(answers)));
}
