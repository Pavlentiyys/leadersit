import "server-only";
import { eq, sql } from "drizzle-orm";
import { leaderboardWindow, rankGroups, rankStudents } from "@/domain/leaderboard";
import { catSpec, type CatSpec } from "@/lib/voxel/cat";
import { db } from "@/server/db";
import { enrollments, groups, profileStats, user, userCats } from "@/server/db/schema";
import { assertTeachesGroup } from "./teacher";
import type { Actor } from "./teams";

/**
 * KT-10 leaderboards. Privacy rule: what students see carries only a nickname, the cat avatar,
 * the level and XP — never names, emails or user ids (the student query doesn't even select
 * them). Teachers of the group also see the real name.
 */

/** One row as a student sees it. */
export type StudentLeaderRow = { rank: number; nickname: string; level: number; xp: number; cat: CatSpec | null; isMe: boolean };
export type GroupLeaderRow = { rank: number; name: string; students: number; averageXp: number; isMine: boolean };
export type StudentLeaderboard = {
  group: { name: string } | null;
  top: StudentLeaderRow[];
  /** the current student's own row when they are outside the top */
  pinned: StudentLeaderRow | null;
  total: number;
  groups: GroupLeaderRow[];
};

const parseCat = (raw: unknown): CatSpec | null => {
  const r = catSpec.safeParse(raw);
  return r.success ? r.data : null;
};

/** XP rows of a group's enrolled students (a missing profile_stats row means 0 XP). */
function groupXpQuery(groupId: string) {
  return db
    .select({
      userId: enrollments.userId,
      nickname: user.nickname,
      xp: sql<number>`coalesce(${profileStats.xp}, 0)`.mapWith(Number),
      xpReachedAt: profileStats.xpReachedAt,
      cat: userCats.spec,
    })
    .from(enrollments)
    .innerJoin(user, eq(user.id, enrollments.userId))
    .leftJoin(profileStats, eq(profileStats.userId, enrollments.userId))
    .leftJoin(userCats, eq(userCats.userId, enrollments.userId))
    .where(eq(enrollments.groupId, groupId));
}

export async function studentLeaderboard(userId: string): Promise<StudentLeaderboard> {
  const [mine] = await db
    .select({ groupId: groups.id, name: groups.name, courseId: groups.courseId })
    .from(enrollments)
    .innerJoin(groups, eq(groups.id, enrollments.groupId))
    .where(eq(enrollments.userId, userId))
    .limit(1);
  if (!mine) return { group: null, top: [], pinned: null, total: 0, groups: [] };

  const [rows, groupRows] = await Promise.all([
    groupXpQuery(mine.groupId),
    db
      .select({
        id: groups.id,
        name: groups.name,
        students: sql<number>`count(${enrollments.userId})`.mapWith(Number),
        totalXp: sql<number>`coalesce(sum(${profileStats.xp}), 0)`.mapWith(Number),
      })
      .from(groups)
      .leftJoin(enrollments, eq(enrollments.groupId, groups.id))
      .leftJoin(profileStats, eq(profileStats.userId, enrollments.userId))
      .where(eq(groups.courseId, mine.courseId))
      .groupBy(groups.id, groups.name),
  ]);

  const ranked = rankStudents(rows.map((r) => ({ ...r, nickname: r.nickname ?? "без ника" })));
  // project: the internal id is used only to mark "me" and never leaves this function
  const view = ranked.map((r): StudentLeaderRow => ({ rank: r.rank, nickname: r.nickname, level: r.level, xp: r.xp, cat: parseCat(r.cat), isMe: r.userId === userId }));
  const { top, pinned, total } = leaderboardWindow(view, (r) => r.isMe);
  return {
    group: { name: mine.name },
    top,
    pinned,
    total,
    groups: rankGroups(groupRows).map((g) => ({ rank: g.rank, name: g.name, students: g.students, averageXp: g.averageXp, isMine: g.id === mine.groupId })),
  };
}

export type TeacherLeaderRow = { rank: number; studentId: string; name: string; nickname: string; level: number; xp: number; cat: CatSpec | null };

/** The whole group, with real names — only for a teacher of that group (or an admin). */
export async function teacherGroupLeaderboard(actor: Actor, groupId: string): Promise<TeacherLeaderRow[]> {
  await assertTeachesGroup(actor, groupId);
  const rows = await db
    .select({
      userId: enrollments.userId,
      name: user.name,
      nickname: user.nickname,
      xp: sql<number>`coalesce(${profileStats.xp}, 0)`.mapWith(Number),
      xpReachedAt: profileStats.xpReachedAt,
      cat: userCats.spec,
    })
    .from(enrollments)
    .innerJoin(user, eq(user.id, enrollments.userId))
    .leftJoin(profileStats, eq(profileStats.userId, enrollments.userId))
    .leftJoin(userCats, eq(userCats.userId, enrollments.userId))
    .where(eq(enrollments.groupId, groupId));
  return rankStudents(rows.map((r) => ({ ...r, nickname: r.nickname ?? "без ника" }))).map((r) => ({
    rank: r.rank,
    studentId: r.userId,
    name: r.name,
    nickname: r.nickname,
    level: r.level,
    xp: r.xp,
    cat: parseCat(r.cat),
  }));
}
