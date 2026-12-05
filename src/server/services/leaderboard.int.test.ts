import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { courses, enrollments, groups, groupTeachers, profileStats, user, userCats } from "@/server/db/schema";
import { studentLeaderboard, teacherGroupLeaderboard } from "./leaderboard";
import { TeamError, type Actor } from "./teams";

const run = randomUUID().slice(0, 8);
const teacher: Actor = { id: `lt-${run}`, role: "teacher" };
const stranger: Actor = { id: `lx-${run}`, role: "teacher" };
const t0 = new Date("2027-02-01T10:00:00Z");
const min = (m: number) => new Date(t0.getTime() + m * 60_000);

// group A: the ordering cases; group B: a smaller group with a higher average
const A = {
  top: `la-top-${run}`, // 300 XP
  early: `la-early-${run}`, // 200 XP, reached first
  late: `la-late-${run}`, // 200 XP, reached later
  zeroB: `la-zb-${run}`, // 0 XP (row present)
  zeroA: `la-za-${run}`, // no profile_stats row at all
};
const filler = Array.from({ length: 48 }, (_, i) => `la-f${String(i).padStart(2, "0")}-${run}`); // 100 XP each
const me = `la-me-${run}`; // 0 XP, nickname sorts last → rank 54, outside the top 50
const B = [`lb-1-${run}`, `lb-2-${run}`];
const students = [...Object.values(A), ...filler, me, ...B];
let groupA = "";
let groupB = "";

beforeAll(async () => {
  const [c] = await db.select().from(courses).limit(1);
  [{ id: groupA }] = await db.insert(groups).values({ courseId: c.id, name: `LB-A ${run}` }).returning();
  [{ id: groupB }] = await db.insert(groups).values({ courseId: c.id, name: `LB-B ${run}` }).returning();
  await db.insert(user).values([
    ...[teacher.id, stranger.id].map((id) => ({ id, name: `Преподаватель ${id}`, email: `${id}@test.local`, emailVerified: true, role: "teacher" as const, nickname: id })),
    ...students.map((id) => ({
      id,
      name: `Настоящее Имя ${id}`,
      email: `${id}@test.local`,
      emailVerified: true,
      role: "student" as const,
      // nicknames chosen so the alphabet would give a DIFFERENT order than the tie-break
      nickname: id === A.early ? `zz-early-${run}` : id === A.late ? `aa-late-${run}` : id === me ? `zzzz-me-${run}` : id,
    })),
  ]);
  await db.insert(groupTeachers).values({ groupId: groupA, teacherId: teacher.id });
  await db.insert(enrollments).values(students.map((id) => ({ userId: id, groupId: B.includes(id) ? groupB : groupA })));
  await db.insert(profileStats).values([
    { userId: A.top, xp: 300, coins: 0, xpReachedAt: min(30) },
    { userId: A.early, xp: 200, coins: 0, xpReachedAt: min(5) },
    { userId: A.late, xp: 200, coins: 0, xpReachedAt: min(20) },
    { userId: A.zeroB, xp: 0, coins: 0, xpReachedAt: min(0) },
    ...filler.map((id, i) => ({ userId: id, xp: 100, coins: 0, xpReachedAt: min(100 + i) })),
    { userId: me, xp: 0, coins: 0, xpReachedAt: min(1) },
    { userId: B[0], xp: 9000, coins: 0, xpReachedAt: min(1) },
    { userId: B[1], xp: 1000, coins: 0, xpReachedAt: min(2) },
  ]);
  await db.insert(userCats).values([
    { userId: A.top, spec: { breed: "bengal", eyes: "#00aa00" } },
    { userId: A.early, spec: { breed: "not-a-breed" } }, // corrupt spec → falls back to null
  ]);
});

afterAll(async () => {
  await db.delete(user).where(inArray(user.id, [teacher.id, stranger.id, ...students]));
  await db.delete(groups).where(inArray(groups.id, [groupA, groupB]));
});

const keysDeep = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => keysDeep(x, out));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      keysDeep(x, out);
    }
  return out;
};

describe("leaderboards (KT-10)", () => {
  it("orders the group by XP, then who reached it first, students without XP last", async () => {
    const lb = await studentLeaderboard(me);
    expect(lb.group?.name).toBe(`LB-A ${run}`);
    expect(lb.total).toBe(54);
    expect(lb.top).toHaveLength(50);
    expect(lb.top.slice(0, 3).map((r) => [r.rank, r.nickname, r.xp])).toEqual([
      [1, A.top, 300],
      [2, `zz-early-${run}`, 200],
      [3, `aa-late-${run}`, 200],
    ]);
    expect(lb.top.slice(3).every((r) => r.xp === 100)).toBe(true);
    expect(lb.top[3].nickname).toBe(filler[0]); // fillers by the time they reached 100
    expect(lb.top.some((r) => r.isMe)).toBe(false);
    // 0 XP after everyone: zero rows (row present or missing alike) sorted by nickname, me last
    expect(lb.pinned).toMatchObject({ rank: 54, nickname: `zzzz-me-${run}`, xp: 0, level: 1, isMe: true });
    expect(lb.top[0].cat).toEqual({ breed: "bengal", eyes: "#00aa00" });
    expect(lb.top[1].cat).toBeNull();
  });

  it("the student payload carries no names, emails or user ids", async () => {
    const lb = await studentLeaderboard(me);
    const keys = keysDeep(lb);
    // "name" appears only on groups (public); student rows are checked key by key below
    for (const k of ["firstName", "lastName", "email", "userId", "id", "studentId"]) expect(keys.has(k), k).toBe(false);
    for (const row of [...lb.top, lb.pinned!]) expect(Object.keys(row).sort()).toEqual(["cat", "isMe", "level", "nickname", "rank", "xp"]);
    const json = JSON.stringify(lb);
    expect(json).not.toContain("Настоящее Имя");
    expect(json).not.toContain("@test.local");
    expect(json).not.toContain(me); // the user id itself never leaves the service
  });

  it("ranks the course's groups by average XP per student and marks mine", async () => {
    const lb = await studentLeaderboard(me);
    const a = lb.groups.find((g) => g.name === `LB-A ${run}`)!;
    const b = lb.groups.find((g) => g.name === `LB-B ${run}`)!;
    expect(b).toMatchObject({ students: 2, averageXp: 5000, isMine: false });
    expect(a).toMatchObject({ students: 54, isMine: true });
    expect(a.averageXp).toBeCloseTo((300 + 200 + 200 + 48 * 100) / 54, 1);
    expect(b.rank).toBeLessThan(a.rank);
    expect(lb.groups.filter((g) => g.isMine)).toHaveLength(1);
    expect(Object.keys(a).sort()).toEqual(["averageXp", "isMine", "name", "rank", "students"]);
  });

  it("a student in the top sees their own row highlighted in place, nothing pinned", async () => {
    const lb = await studentLeaderboard(A.late);
    expect(lb.pinned).toBeNull();
    expect(lb.top.filter((r) => r.isMe).map((r) => r.rank)).toEqual([3]);
  });

  it("the group's teacher sees the same order with real names; another teacher is refused", async () => {
    const rows = await teacherGroupLeaderboard(teacher, groupA);
    expect(rows).toHaveLength(54);
    expect(rows.slice(0, 3).map((r) => r.studentId)).toEqual([A.top, A.early, A.late]);
    expect(rows[0].name).toBe(`Настоящее Имя ${A.top}`);
    expect(rows.at(-1)).toMatchObject({ studentId: me, rank: 54 });
    await expect(teacherGroupLeaderboard(stranger, groupA)).rejects.toBeInstanceOf(TeamError);
    await expect(teacherGroupLeaderboard({ id: me, role: "student" }, groupA)).rejects.toBeInstanceOf(TeamError);
  });
});
