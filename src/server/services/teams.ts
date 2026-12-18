import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, sql, sum } from "drizzle-orm";
import { checkTeam, studyRating, teamHealth, TEAM_MAX } from "@/domain/progress";
import type { Role } from "@/server/auth";
import { db } from "@/server/db";
import {
  auditLog,
  enrollments,
  groupTeachers,
  scoreEvents,
  settings,
  teamJoinRequests,
  messages,
  tasks,
  teamMembers,
  teams,
  user,
} from "@/server/db/schema";
import { award } from "./achievements";
import { listModules } from "./attempts";

export class TeamError extends Error {
  constructor(public code: "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "RULES" | "LOCKED", message: string) {
    super(message);
  }
}

export type Actor = { id: string; role: Role };

/* ───────── audit ───────── */

export async function audit(actorId: string | null, action: string, entity: string, entityId: string | null, groupId: string | null, meta?: Record<string, unknown>) {
  await db.insert(auditLog).values({ actorId, action, entity, entityId, groupId, meta });
}

/* ───────── rating (ТЗ: средний балл модулей ± баллы преподавателя) ───────── */

export async function teamThreshold(): Promise<number> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "team_threshold")).limit(1);
  return typeof row?.value === "number" ? row.value : 50;
}

export async function ratingFor(userId: string): Promise<number> {
  const mods = await listModules(userId);
  const open = mods.filter((m) => m.access.state === "open").map((m) => m.best);
  const [{ pts }] = await db.select({ pts: sum(scoreEvents.points) }).from(scoreEvents).where(eq(scoreEvents.userId, userId));
  return studyRating({ openModuleBest: open, teacherPoints: Number(pts ?? 0) });
}

/* ───────── access ───────── */

async function groupOf(userId: string) {
  const [e] = await db.select({ groupId: enrollments.groupId }).from(enrollments).where(eq(enrollments.userId, userId)).limit(1);
  return e?.groupId ?? null;
}

/** Students: only their own team. Teachers: teams of groups they teach. Admins: all. (TC-06) */
export async function assertTeamAccess(actor: Actor, teamId: string) {
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
  if (!team) throw new TeamError("NOT_FOUND", "Команда не найдена");
  if (actor.role === "admin") return team;
  if (actor.role === "teacher") {
    const [t] = await db.select().from(groupTeachers).where(and(eq(groupTeachers.groupId, team.groupId), eq(groupTeachers.teacherId, actor.id))).limit(1);
    if (t) return team;
  } else {
    const [m] = await db.select().from(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, actor.id))).limit(1);
    if (m) return team;
  }
  throw new TeamError("FORBIDDEN", "Нет доступа к этой команде");
}

/* ───────── read models ───────── */

export type TeamMemberView = { userId: string; nickname: string; name: string | null; teamRole: string; rating: number; isLeader: boolean };

export async function teamMembersView(teamId: string, withNames: boolean): Promise<TeamMemberView[]> {
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  const rows = await db
    .select({ userId: teamMembers.userId, teamRole: teamMembers.teamRole, nickname: user.nickname, name: user.name })
    .from(teamMembers)
    .innerJoin(user, eq(user.id, teamMembers.userId))
    .where(eq(teamMembers.teamId, teamId))
    .orderBy(asc(teamMembers.joinedAt));
  return Promise.all(
    rows.map(async (r) => ({
      userId: r.userId,
      nickname: r.nickname ?? "—",
      name: withNames ? r.name : null,
      teamRole: r.teamRole,
      rating: await ratingFor(r.userId),
      isLeader: team.leaderId === r.userId,
    })),
  );
}

export async function myTeam(userId: string) {
  const [m] = await db.select({ teamId: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.userId, userId)).limit(1);
  if (!m) return null;
  const [team] = await db.select().from(teams).where(eq(teams.id, m.teamId));
  return team;
}

/** Teams of the student's group that are still accepting members, with my pending request if any. */
export async function openTeamsForStudent(userId: string) {
  const groupId = await groupOf(userId);
  if (!groupId) return [];
  const list = await db.select().from(teams).where(eq(teams.groupId, groupId)).orderBy(asc(teams.createdAt));
  const counts = await db
    .select({ teamId: teamMembers.teamId, n: sql<number>`count(*)::int` })
    .from(teamMembers)
    .where(inArray(teamMembers.teamId, list.length ? list.map((t) => t.id) : ["00000000-0000-0000-0000-000000000000"]))
    .groupBy(teamMembers.teamId);
  const mine = await db.select().from(teamJoinRequests).where(and(eq(teamJoinRequests.userId, userId), eq(teamJoinRequests.status, "pending")));
  return list.map((t) => ({ ...t, members: counts.find((c) => c.teamId === t.id)?.n ?? 0, requested: mine.some((r) => r.teamId === t.id) }));
}

/* ───────── commands ───────── */

/** Re-evaluate a team after membership or rating changes (ТЗ 3.2–3.3). */
async function refreshStatus(teamId: string) {
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  const members = await teamMembersView(teamId, false);
  const threshold = await teamThreshold();
  const ratings = members.map((m) => m.rating);
  let status = team.status;
  if (team.status === "forming") {
    if (checkTeam(ratings, threshold).ok) status = "active";
  } else {
    // ТЗ 3.3: a formed team stays formed; below-threshold only raises a teacher warning
    status = teamHealth(ratings, threshold) === "needs-adjustment" ? "needs_adjustment" : "active";
  }
  if (status !== team.status) {
    await db.update(teams).set({ status }).where(eq(teams.id, teamId));
    await audit(null, `team.status.${status}`, "team", teamId, team.groupId, { ratings, threshold });
  }
  // «Командный кот»: everyone in a formed team (idempotent, so late joiners get it too)
  if (status !== "forming") for (const m of members) await award(m.userId, "team-cat", `team:${teamId}`);
  return { status, check: checkTeam(ratings, threshold) };
}

export async function createTeam(actor: Actor, name: string) {
  if (actor.role !== "student") throw new TeamError("FORBIDDEN", "Команды создают студенты");
  const groupId = await groupOf(actor.id);
  if (!groupId) throw new TeamError("RULES", "Ты не состоишь в учебной группе");
  if (await myTeam(actor.id)) throw new TeamError("CONFLICT", "Ты уже в команде — по правилам курса команда одна");
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 40) throw new TeamError("RULES", "Название — от 2 до 40 символов");
  // «QA-кот» and «qa-кот» side by side only confuse classmates
  const [twin] = await db.select({ id: teams.id }).from(teams).where(and(eq(teams.groupId, groupId), sql`lower(${teams.name}) = lower(${clean})`)).limit(1);
  if (twin) throw new TeamError("CONFLICT", "Команда с таким названием в группе уже есть");
  const team = await db.transaction(async (tx) => {
    const [t] = await tx.insert(teams).values({ groupId, name: clean, leaderId: actor.id }).returning();
    await tx.insert(teamMembers).values({ teamId: t.id, userId: actor.id, teamRole: "лидер" });
    await tx.update(teamJoinRequests).set({ status: "withdrawn" }).where(and(eq(teamJoinRequests.userId, actor.id), eq(teamJoinRequests.status, "pending")));
    return t;
  });
  await audit(actor.id, "team.created", "team", team.id, groupId, { name: clean });
  return team;
}

export async function requestToJoin(actor: Actor, teamId: string) {
  if (actor.role !== "student") throw new TeamError("FORBIDDEN", "Заявки подают студенты");
  if (await myTeam(actor.id)) throw new TeamError("CONFLICT", "Ты уже в команде");
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!team || team.groupId !== (await groupOf(actor.id))) throw new TeamError("NOT_FOUND", "Команда не найдена в твоей группе");
  if (team.lockedAt) throw membershipLocked();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
  if (n >= TEAM_MAX) throw new TeamError("RULES", `В команде уже ${TEAM_MAX} человек — это максимум`);
  const [existing] = await db.select().from(teamJoinRequests).where(and(eq(teamJoinRequests.teamId, teamId), eq(teamJoinRequests.userId, actor.id), eq(teamJoinRequests.status, "pending")));
  if (existing) return existing;
  const [req] = await db.insert(teamJoinRequests).values({ teamId, userId: actor.id }).returning();
  await audit(actor.id, "team.join_requested", "team", teamId, team.groupId);
  return req;
}

/** A student changes their mind before the leader answers. */
export async function withdrawRequest(actor: Actor, teamId: string) {
  await db
    .update(teamJoinRequests)
    .set({ status: "withdrawn" })
    .where(and(eq(teamJoinRequests.teamId, teamId), eq(teamJoinRequests.userId, actor.id), eq(teamJoinRequests.status, "pending")));
  return null;
}

/**
 * The lobby's "join" button. Everyone may have left a team that kept its board or chat:
 * nobody is there to approve a request, so the first one back takes it over as leader.
 */
export async function joinTeam(actor: Actor, teamId: string) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
  if (n > 0) return requestToJoin(actor, teamId);
  if (actor.role !== "student") throw new TeamError("FORBIDDEN", "Заявки подают студенты");
  if (await myTeam(actor.id)) throw new TeamError("CONFLICT", "Ты уже в команде");
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!team || team.groupId !== (await groupOf(actor.id))) throw new TeamError("NOT_FOUND", "Команда не найдена в твоей группе");
  if (team.lockedAt) throw membershipLocked();
  await db.transaction(async (tx) => {
    await tx.insert(teamMembers).values({ teamId, userId: actor.id, teamRole: "лидер" });
    await tx.update(teams).set({ leaderId: actor.id }).where(eq(teams.id, teamId));
    await tx.update(teamJoinRequests).set({ status: "withdrawn" }).where(and(eq(teamJoinRequests.userId, actor.id), eq(teamJoinRequests.status, "pending")));
  });
  await audit(actor.id, "team.claimed", "team", teamId, team.groupId);
  await refreshStatus(teamId);
  return null;
}

/** FR-14: in a locked team only the teacher changes who's in it. */
const membershipLocked = () => new TeamError("LOCKED", "Преподаватель зафиксировал состав команды");

/** The leader or a teacher of the group approves/rejects (ТЗ 3.3). Approval re-checks the rules. */
export async function decideRequest(actor: Actor, requestId: string, approve: boolean) {
  const [req] = await db.select().from(teamJoinRequests).where(eq(teamJoinRequests.id, requestId));
  if (!req || req.status !== "pending") throw new TeamError("NOT_FOUND", "Заявка не найдена или уже рассмотрена");
  const team = await assertTeamAccess(actor, req.teamId);
  if (actor.role === "student" && team.leaderId !== actor.id) throw new TeamError("FORBIDDEN", "Решать по заявкам может лидер команды или преподаватель");
  if (actor.role === "student" && team.lockedAt) throw membershipLocked();

  if (approve) {
    await db.transaction(async (tx) => {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(teamMembers).where(eq(teamMembers.teamId, req.teamId));
      if (n >= TEAM_MAX) throw new TeamError("RULES", `В команде уже ${TEAM_MAX} человек`);
      await tx.insert(teamMembers).values({ teamId: req.teamId, userId: req.userId }); // unique: one team per student
      await tx.update(teamJoinRequests).set({ status: "approved", decidedBy: actor.id, decidedAt: new Date() }).where(eq(teamJoinRequests.id, requestId));
      await tx.update(teamJoinRequests).set({ status: "withdrawn" }).where(and(eq(teamJoinRequests.userId, req.userId), eq(teamJoinRequests.status, "pending")));
    }).catch((e) => {
      if ((e as { code?: string; cause?: { code?: string } })?.cause?.code === "23505") throw new TeamError("CONFLICT", "Этот студент уже вступил в другую команду");
      throw e;
    });
  } else {
    await db.update(teamJoinRequests).set({ status: "rejected", decidedBy: actor.id, decidedAt: new Date() }).where(eq(teamJoinRequests.id, requestId));
  }
  await audit(actor.id, approve ? "team.join_approved" : "team.join_rejected", "team", req.teamId, team.groupId, { userId: req.userId });
  return refreshStatus(req.teamId);
}

/* ───────── invite links ───────── */

/** The token part of /team/join/<token>: 32 lowercase hex chars (see teams.inviteToken). */
export const INVITE_TOKEN_RE = /^[0-9a-f]{32}$/;

export type InviteView =
  | { state: "invalid" }
  | { state: "member" }
  | { state: "other-team"; teamName: string }
  | { state: "locked" | "full" | "open"; team: { name: string; members: { nickname: string; isLeader: boolean }[] } };

/**
 * What a student sees on opening an invite link. A link of another group's team reads as invalid:
 * it shows nothing about that team (TC-06).
 */
export async function teamByInvite(actor: Actor, token: string): Promise<InviteView> {
  if (!INVITE_TOKEN_RE.test(token)) return { state: "invalid" };
  const [team] = await db.select().from(teams).where(eq(teams.inviteToken, token)).limit(1);
  if (!team || team.groupId !== (await groupOf(actor.id))) return { state: "invalid" };
  const mine = await myTeam(actor.id);
  if (mine?.id === team.id) return { state: "member" };
  if (mine) return { state: "other-team", teamName: mine.name };
  // nicknames only (no ratings: those need every member's module results)
  const members = await db
    .select({ userId: teamMembers.userId, nickname: user.nickname })
    .from(teamMembers)
    .innerJoin(user, eq(user.id, teamMembers.userId))
    .where(eq(teamMembers.teamId, team.id))
    .orderBy(asc(teamMembers.joinedAt));
  const view = { name: team.name, members: members.map((m) => ({ nickname: m.nickname ?? "—", isLeader: m.userId === team.leaderId })) };
  if (team.lockedAt) return { state: "locked", team: view };
  if (members.length >= TEAM_MAX) return { state: "full", team: view };
  return { state: "open", team: view };
}

/**
 * Join by the team's invite link: the leader shared it, so no request to approve. The same rules
 * as approving a request apply — own group, one team per student, at most TEAM_MAX, not locked.
 */
export async function joinByInvite(actor: Actor, token: string) {
  if (actor.role !== "student") throw new TeamError("FORBIDDEN", "По ссылке вступают студенты");
  const invalid = () => new TeamError("NOT_FOUND", "Ссылка недействительна — попроси у лидера новую");
  if (!INVITE_TOKEN_RE.test(token)) throw invalid();
  const [team] = await db.select().from(teams).where(eq(teams.inviteToken, token)).limit(1);
  if (!team || team.groupId !== (await groupOf(actor.id))) throw invalid();
  if (await myTeam(actor.id)) throw new TeamError("CONFLICT", "Ты уже в команде — по правилам курса команда одна");
  if (team.lockedAt) throw membershipLocked();

  await db
    .transaction(async (tx) => {
      // lock the team row so two classmates can't both take the last seat
      await tx.execute(sql`select 1 from ${teams} where ${teams.id} = ${team.id} for update`);
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(teamMembers).where(eq(teamMembers.teamId, team.id));
      if (n >= TEAM_MAX) throw new TeamError("RULES", `В команде уже ${TEAM_MAX} человек — это максимум`);
      await tx.insert(teamMembers).values({ teamId: team.id, userId: actor.id }); // unique: one team per student
      await tx.update(teamJoinRequests).set({ status: "withdrawn" }).where(and(eq(teamJoinRequests.userId, actor.id), eq(teamJoinRequests.status, "pending")));
    })
    .catch((e) => {
      if ((e as { code?: string; cause?: { code?: string } })?.cause?.code === "23505") throw new TeamError("CONFLICT", "Ты уже вступил(а) в другую команду");
      throw e;
    });
  await audit(actor.id, "team.joined_by_link", "team", team.id, team.groupId);
  await refreshStatus(team.id);
  return team;
}

/** The leader issues a new invite link; the old one stops working at once. */
export async function resetInviteLink(actor: Actor) {
  const team = await myTeam(actor.id);
  if (!team) throw new TeamError("NOT_FOUND", "Ты не в команде");
  if (team.leaderId !== actor.id) throw new TeamError("FORBIDDEN", "Ссылку-приглашение меняет лидер команды");
  const token = randomBytes(16).toString("hex");
  await db.update(teams).set({ inviteToken: token }).where(eq(teams.id, team.id));
  await audit(actor.id, "team.invite_reset", "team", team.id, team.groupId);
  return token;
}

export async function leaveTeam(actor: Actor) {
  const team = await myTeam(actor.id);
  if (!team) throw new TeamError("NOT_FOUND", "Ты не в команде");
  if (team.lockedAt) throw membershipLocked();
  await db.delete(teamMembers).where(and(eq(teamMembers.teamId, team.id), eq(teamMembers.userId, actor.id)));
  // the last one out of a team that never got to work: no empty shell left in the group's list
  const [{ left }] = await db.select({ left: sql<number>`count(*)::int` }).from(teamMembers).where(eq(teamMembers.teamId, team.id));
  if (left === 0) {
    const [t] = await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.teamId, team.id)).limit(1);
    const [m] = await db.select({ id: messages.id }).from(messages).where(eq(messages.teamId, team.id)).limit(1);
    if (!t && !m) {
      await db.delete(teams).where(eq(teams.id, team.id));
      await audit(actor.id, "team.disbanded", "team", team.id, team.groupId, { name: team.name });
      return null;
    }
  }
  if (team.leaderId === actor.id) {
    const [next] = await db.select().from(teamMembers).where(eq(teamMembers.teamId, team.id)).orderBy(asc(teamMembers.joinedAt)).limit(1);
    await db.update(teams).set({ leaderId: next?.userId ?? null }).where(eq(teams.id, team.id));
  }
  await audit(actor.id, "team.left", "team", team.id, team.groupId);
  return refreshStatus(team.id);
}

export async function pendingRequests(teamId: string) {
  return db
    .select({ id: teamJoinRequests.id, userId: teamJoinRequests.userId, nickname: user.nickname, createdAt: teamJoinRequests.createdAt })
    .from(teamJoinRequests)
    .innerJoin(user, eq(user.id, teamJoinRequests.userId))
    .where(and(eq(teamJoinRequests.teamId, teamId), eq(teamJoinRequests.status, "pending")))
    .orderBy(asc(teamJoinRequests.createdAt));
}

export async function teamCheck(teamId: string) {
  const members = await teamMembersView(teamId, false);
  return checkTeam(members.map((m) => m.rating), await teamThreshold());
}
