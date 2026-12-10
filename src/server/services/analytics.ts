import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { dueBy, figures, ofStudent, ofTeam, timeline, within, type Facts, type Figures, type PeriodChoice } from "@/domain/analytics";
import { db } from "@/server/db";
import { enrollments, groups, messages, taskComments, taskEvents, tasks, teamMembers, teams, user } from "@/server/db/schema";
import { STATUS_LABEL } from "./board";
import { assertTeachesGroup } from "./teacher";
import { ratingFor, TeamError, type Actor } from "./teams";

/** One report behind the analytics page, the Excel file and the PDF — so their numbers can't disagree. */
export type Report = {
  group: { id: string; name: string };
  /** the selected team; null = the whole group */
  team: { id: string; name: string } | null;
  period: PeriodChoice;
  generatedAt: Date;
  /** every team of the group, for the filter */
  choices: { id: string; name: string }[];
  total: Figures;
  timeline: ReturnType<typeof timeline>;
  teams: { id: string; name: string; status: string; members: number; rating: number | null; figures: Figures }[];
  students: { id: string; name: string; nickname: string; team: string; rating: number; figures: Figures }[];
  tasks: { number: number; team: string; title: string; status: string; assignee: string; createdAt: Date; deadline: Date | null; doneAt: Date | null; due: DueState }[];
};
export type DueState = "on-time" | "late" | "overdue" | "none";
export const DUE_LABEL: Record<DueState, string> = { "on-time": "в срок", late: "с опозданием", overdue: "просрочена", none: "—" };

const NONE = "00000000-0000-0000-0000-000000000000";
const orNone = (ids: string[]) => (ids.length ? ids : [NONE]);
const isUuid = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

export async function groupReport(actor: Actor, groupId: string, teamId: string | null, period: PeriodChoice, now = new Date()): Promise<Report> {
  if (!isUuid(groupId) || (teamId && !isUuid(teamId))) throw new TeamError("NOT_FOUND", "Группа или команда не найдена");
  await assertTeachesGroup(actor, groupId);
  const [group] = await db.select({ id: groups.id, name: groups.name }).from(groups).where(eq(groups.id, groupId));
  if (!group) throw new TeamError("NOT_FOUND", "Группа не найдена");
  const allTeams = await db.select().from(teams).where(eq(teams.groupId, groupId)).orderBy(teams.name);
  const team = teamId ? allTeams.find((t) => t.id === teamId) : null;
  if (teamId && !team) throw new TeamError("NOT_FOUND", "В этой группе нет такой команды");
  const scope = team ? [team] : allTeams;
  const teamIds = orNone(scope.map((t) => t.id));

  // a task is done since it last entered Done — read from its history, which nobody can edit
  const doneAt = db
    .select({ taskId: taskEvents.taskId, at: sql<Date>`max(${taskEvents.createdAt})`.mapWith(taskEvents.createdAt).as("at") })
    .from(taskEvents)
    .where(and(eq(taskEvents.action, "moved"), eq(taskEvents.toStatus, "done")))
    .groupBy(taskEvents.taskId)
    .as("done_at");
  const [taskRows, said, commented, people] = await Promise.all([
    db
      .select({ task: tasks, doneAt: doneAt.at, assignee: user.name })
      .from(tasks)
      .leftJoin(doneAt, eq(doneAt.taskId, tasks.id))
      .leftJoin(user, eq(user.id, tasks.assigneeId))
      .where(inArray(tasks.teamId, teamIds))
      .orderBy(tasks.teamId, tasks.number),
    db.select({ teamId: messages.teamId, userId: messages.authorId, at: messages.createdAt }).from(messages).where(inArray(messages.teamId, teamIds)),
    db.select({ teamId: tasks.teamId, userId: taskComments.authorId, at: taskComments.createdAt }).from(taskComments).innerJoin(tasks, eq(tasks.id, taskComments.taskId)).where(inArray(tasks.teamId, teamIds)),
    db
      .select({ id: user.id, name: user.name, nickname: user.nickname, teamId: teamMembers.teamId })
      .from(enrollments)
      .innerJoin(user, eq(user.id, enrollments.userId))
      .leftJoin(teamMembers, eq(teamMembers.userId, user.id))
      .where(team ? and(eq(enrollments.groupId, groupId), eq(teamMembers.teamId, team.id)) : eq(enrollments.groupId, groupId))
      .orderBy(user.name),
  ]);

  const facts: Facts = {
    tasks: taskRows.map(({ task: t, doneAt }) => ({ id: t.id, teamId: t.teamId, assigneeId: t.assigneeId, createdAt: t.createdAt, deadline: t.deadline, doneAt: t.status === "done" ? (doneAt ?? t.updatedAt) : null })),
    messages: said,
    comments: commented,
  };
  const teamName = new Map(allTeams.map((t) => [t.id, t.name]));
  const rated = await Promise.all(people.map(async (p) => ({ ...p, rating: await ratingFor(p.id) })));
  const p = period.period;

  return {
    group,
    team: team ? { id: team.id, name: team.name } : null,
    period,
    generatedAt: now,
    choices: allTeams.map((t) => ({ id: t.id, name: t.name })),
    total: figures(facts, p, now),
    timeline: timeline(facts, p, now),
    teams: scope.map((t) => {
      const members = rated.filter((r) => r.teamId === t.id);
      return {
        id: t.id,
        name: t.name,
        status: t.status,
        members: members.length,
        rating: members.length ? Math.round((members.reduce((s, m) => s + m.rating, 0) / members.length) * 10) / 10 : null,
        figures: figures(ofTeam(facts, t.id), p, now),
      };
    }),
    students: rated.map((s) => ({ id: s.id, name: s.name, nickname: s.nickname ?? "—", team: s.teamId ? (teamName.get(s.teamId) ?? "—") : "—", rating: s.rating, figures: figures(ofStudent(facts, s.id), p, now) })),
    // what the period is about: born in it, finished in it, or still unfinished
    tasks: taskRows.flatMap(({ task: t, assignee }, i) => {
      const { doneAt } = facts.tasks[i];
      if (doneAt && !within(p, doneAt) && !within(p, t.createdAt)) return [];
      const due: DueState = !t.deadline ? "none" : doneAt ? (doneAt < dueBy(t.deadline) ? "on-time" : "late") : now >= dueBy(t.deadline) ? "overdue" : "none";
      return [{ number: t.number, team: teamName.get(t.teamId) ?? "—", title: t.title, status: STATUS_LABEL[t.status], assignee: assignee ?? "—", createdAt: t.createdAt, deadline: t.deadline, doneAt, due }];
    }),
  };
}
