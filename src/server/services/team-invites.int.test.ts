/**
 * Team invite links on a real Postgres: a classmate joins straight from the link (no request),
 * under the same rules as an approved request; the leader resets the link to kill old copies.
 * Each run creates its own two groups and students and removes them afterwards.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { auditLog, courses, enrollments, groups, teamJoinRequests, teamMembers, teams, user } from "@/server/db/schema";
import { createTeam, joinByInvite, requestToJoin, resetInviteLink, teamByInvite, TeamError, type Actor } from "./teams";

const run = randomUUID().slice(0, 8);
const ids: string[] = [];
const groupIds: string[] = [];
const st = (i: number): Actor => ({ id: `inv${i}-${run}`, role: "student" });
const outsider: Actor = { id: `invx-${run}`, role: "student" };

async function mkStudent(a: Actor, groupId: string) {
  await db.insert(user).values({ id: a.id, name: a.id, email: `${a.id}@test.local`, emailVerified: true, role: "student", nickname: a.id });
  ids.push(a.id);
  await db.insert(enrollments).values({ userId: a.id, groupId });
}
const tokenOf = async (teamId: string) => (await db.select({ t: teams.inviteToken }).from(teams).where(eq(teams.id, teamId)))[0].t;
const isMember = async (a: Actor, teamId: string) =>
  (await db.select().from(teamMembers).where(and(eq(teamMembers.userId, a.id), eq(teamMembers.teamId, teamId)))).length === 1;
const code = (p: Promise<unknown>) => p.then(() => "ok", (e: unknown) => (e instanceof TeamError ? e.code : String(e)));

beforeAll(async () => {
  const [c] = await db.select().from(courses).limit(1);
  const [g] = await db.insert(groups).values({ courseId: c.id, name: `inv-${run}` }).returning();
  const [other] = await db.insert(groups).values({ courseId: c.id, name: `inv-other-${run}` }).returning();
  groupIds.push(g.id, other.id);
  for (let i = 1; i <= 9; i++) await mkStudent(st(i), g.id);
  await mkStudent(outsider, other.id);
});

afterAll(async () => {
  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table audit_log disable trigger audit_log_append_only`);
    await tx.delete(auditLog).where(inArray(auditLog.groupId, groupIds));
    await tx.delete(teams).where(inArray(teams.groupId, groupIds));
    await tx.delete(user).where(inArray(user.id, ids));
    await tx.delete(groups).where(inArray(groups.id, groupIds));
    await tx.execute(sql`alter table audit_log enable trigger audit_log_append_only`);
  });
});

describe("team invite links", () => {
  let teamId = "";
  it("every team has its own 32-hex token from the start", async () => {
    const t = await createTeam(st(1), "Ссылочные");
    teamId = t.id;
    expect(await tokenOf(teamId)).toMatch(/^[0-9a-f]{32}$/);
    expect(await tokenOf((await createTeam(st(9), "Вторая")).id)).not.toBe(await tokenOf(teamId));
  });

  it("a classmate sees the team and joins at once — no request, own pending requests withdrawn", async () => {
    const token = await tokenOf(teamId);
    const other = (await db.select().from(teams).where(and(eq(teams.name, "Вторая"), eq(teams.groupId, groupIds[0]))))[0];
    await requestToJoin(st(2), other.id);
    expect(await teamByInvite(st(2), token)).toEqual({ state: "open", team: { name: "Ссылочные", members: [{ nickname: st(1).id, isLeader: true }] } });
    await joinByInvite(st(2), token);
    expect(await isMember(st(2), teamId)).toBe(true);
    expect(await teamByInvite(st(2), token)).toEqual({ state: "member" });
    const pending = await db.select().from(teamJoinRequests).where(and(eq(teamJoinRequests.userId, st(2).id), eq(teamJoinRequests.status, "pending")));
    expect(pending).toHaveLength(0);
    const log = await db.select().from(auditLog).where(and(eq(auditLog.entityId, teamId), eq(auditLog.action, "team.joined_by_link")));
    expect(log.map((l) => l.actorId)).toEqual([st(2).id]);
  });

  it("someone already in a team is told so and can't join a second one", async () => {
    const token = await tokenOf(teamId);
    expect(await teamByInvite(st(9), token)).toEqual({ state: "other-team", teamName: "Вторая" });
    expect(await code(joinByInvite(st(9), token))).toBe("CONFLICT");
  });

  it("another group's student, a made-up token and a teacher get nothing", async () => {
    const token = await tokenOf(teamId);
    expect(await teamByInvite(outsider, token)).toEqual({ state: "invalid" });
    expect(await code(joinByInvite(outsider, token))).toBe("NOT_FOUND");
    expect(await teamByInvite(st(3), "0".repeat(32))).toEqual({ state: "invalid" });
    expect(await teamByInvite(st(3), "not-a-token")).toEqual({ state: "invalid" });
    expect(await code(joinByInvite({ id: st(3).id, role: "teacher" }, token))).toBe("FORBIDDEN");
    expect(await isMember(outsider, teamId)).toBe(false);
  });

  it("only the leader resets the link; the old one stops working, the new one works", async () => {
    const old = await tokenOf(teamId);
    expect(await code(resetInviteLink(st(2)))).toBe("FORBIDDEN");
    const fresh = await resetInviteLink(st(1));
    expect(fresh).toMatch(/^[0-9a-f]{32}$/);
    expect(fresh).not.toBe(old);
    expect(await teamByInvite(st(3), old)).toEqual({ state: "invalid" });
    expect(await code(joinByInvite(st(3), old))).toBe("NOT_FOUND");
    await joinByInvite(st(3), fresh);
    expect(await isMember(st(3), teamId)).toBe(true);
  });

  it("a locked team can't be joined by link", async () => {
    await db.update(teams).set({ lockedAt: new Date(), lockReason: "тест" }).where(eq(teams.id, teamId));
    const token = await tokenOf(teamId);
    expect((await teamByInvite(st(4), token)).state).toBe("locked");
    expect(await code(joinByInvite(st(4), token))).toBe("LOCKED");
    await db.update(teams).set({ lockedAt: null, lockReason: null }).where(eq(teams.id, teamId));
  });

  it("a full team (5) shows «full»; racing for the last seat lets exactly one in", async () => {
    const token = await tokenOf(teamId);
    await joinByInvite(st(4), token); // 4 members now
    const results = await Promise.all([st(5), st(6), st(7)].map((a) => code(joinByInvite(a, token))));
    expect(results.filter((r) => r === "ok")).toHaveLength(1);
    expect(results.filter((r) => r === "RULES")).toHaveLength(2);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
    expect(n).toBe(5);
    expect((await teamByInvite(st(8), token)).state).toBe("full");
    expect(await code(joinByInvite(st(8), token))).toBe("RULES");
  });
});
