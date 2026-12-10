// FR-13: sprints and the results of Scrum ceremonies — the rules that need no database.
import { z } from "zod";

export const SPRINT_MAX_DAYS = 28;
const DAY = 24 * 3600_000;

export type SprintStatus = "planning" | "active" | "closed";
export const SPRINT_STATUS_LABEL: Record<SprintStatus, string> = { planning: "Планирование", active: "Идёт", closed: "Завершён" };

const notes = (max: number) => z.string().trim().max(max, { error: `Не длиннее ${max} символов` }).default("");

/** Calendar days a sprint covers, both ends included. */
export function sprintDays(startsAt: Date, endsAt: Date): number {
  return Math.floor((endsAt.getTime() - startsAt.getTime()) / DAY) + 1;
}

/** Sprint planning: what the team commits to, for how long, and who facilitates. */
export const planningInput = z
  .object({
    name: z.string().trim().min(3, { error: "Название спринта — минимум 3 символа" }).max(60, { error: "Название спринта — до 60 символов" }),
    goal: notes(300),
    startsAt: z.coerce.date({ error: "Укажите дату начала" }),
    endsAt: z.coerce.date({ error: "Укажите дату окончания" }),
    scrumMasterId: z.string().min(1).nullable().default(null),
    planningNotes: notes(4000),
  })
  .refine((v) => v.endsAt.getTime() >= v.startsAt.getTime(), { error: "Спринт не может закончиться раньше, чем начнётся", path: ["endsAt"] })
  .refine((v) => sprintDays(v.startsAt, v.endsAt) <= SPRINT_MAX_DAYS, { error: `Спринт — не длиннее ${SPRINT_MAX_DAYS} дней`, path: ["endsAt"] });
export type PlanningInput = z.infer<typeof planningInput>;

/** Sprint review and retrospective. Drafts may be empty; closing checks them with `closeProblems`. */
export const ceremoniesInput = z.object({
  reviewNotes: notes(4000),
  retroWell: notes(2000),
  retroImprove: notes(2000),
  retroActions: notes(2000),
});
export type CeremoniesInput = z.infer<typeof ceremoniesInput>;

/** Why the sprint can't be closed yet — empty when it can. The ТЗ asks to keep the ceremonies' results. */
export function closeProblems(c: CeremoniesInput): string[] {
  const out: string[] = [];
  if (c.reviewNotes.trim().length < 10) out.push("Запишите итоги обзора спринта (review) — хотя бы пару предложений");
  if (!c.retroWell.trim() && !c.retroImprove.trim() && !c.retroActions.trim()) out.push("Заполните ретроспективу: что прошло хорошо, что улучшить или что делаем дальше");
  return out;
}

/** Why the sprint can't start yet — empty when it can. */
export function startProblems(taskCount: number): string[] {
  return taskCount > 0 ? [] : ["Добавьте в спринт хотя бы одну задачу"];
}

export type Progress = { total: number; done: number; percent: number };
export function sprintProgress(statuses: readonly string[]): Progress {
  const total = statuses.length;
  const done = statuses.filter((s) => s === "done").length;
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** Average tasks done per closed sprint — the team's velocity, rounded to a tenth. Null before the first sprint closes. */
export function velocity(closed: readonly { completed: number | null }[]): number | null {
  const done = closed.filter((s) => s.completed !== null);
  if (!done.length) return null;
  return Math.round((done.reduce((a, s) => a + (s.completed ?? 0), 0) / done.length) * 10) / 10;
}
