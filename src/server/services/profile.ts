import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { levelFor } from "@/domain/economy";
import { changedFields, profileInput, type ProfileInput } from "@/domain/profile";
import { catSpec, type CatSpec } from "@/lib/voxel/cat";
import { db } from "@/server/db";
import { achievements, auditLog, courses, enrollments, groups, profileStats, studentProfiles, user, userAchievements, userCats } from "@/server/db/schema";
import { assertTeachesGroup } from "./teacher";
import { myTeam, ratingFor, TeamError, type Actor } from "./teams";

export async function getHud(userId: string) {
  const [s] = await db.select().from(profileStats).where(eq(profileStats.userId, userId)).limit(1);
  const xp = s?.xp ?? 0;
  return { xp, coins: s?.coins ?? 0, ...levelFor(xp) };
}

/* ───────── FR-02 profile ───────── */

/**
 * Who sees what (ТЗ §2 + ADR-0001 п.7 «приватность»):
 * - the student themself — everything they can edit, plus the study rating;
 * - classmates of the same course — nickname, cat, group, level, skills, «о себе», achievements, team;
 *   never the real name or grades;
 * - a teacher of the student's group (or an admin) — all of the above plus the name and rating.
 * Anyone else gets `null`, the same as for a nickname that doesn't exist.
 */
export type ProfileAudience = "self" | "classmate" | "teacher";

export type ProfileView = {
  audience: ProfileAudience;
  /** teacher only */
  userId: string | null;
  nickname: string;
  /** self and teacher only */
  name: { firstName: string; lastName: string } | null;
  group: string;
  course: string;
  cat: CatSpec | null;
  level: number;
  xp: number;
  skills: string[];
  about: string;
  achievements: { code: string; title: string; rarity: "common" | "rare" | "epic"; at: Date }[];
  team: string | null;
  /** study rating — self and teacher only */
  rating: number | null;
  updatedAt: Date | null;
};

type Target = {
  id: string;
  nickname: string | null;
  firstName: string | null;
  lastName: string | null;
  name: string;
  groupId: string;
  group: string;
  courseId: string;
  course: string;
};

const targetQuery = () =>
  db
    .select({
      id: user.id,
      nickname: user.nickname,
      firstName: user.firstName,
      lastName: user.lastName,
      name: user.name,
      groupId: groups.id,
      group: groups.name,
      courseId: courses.id,
      course: courses.title,
    })
    .from(user)
    .innerJoin(enrollments, eq(enrollments.userId, user.id))
    .innerJoin(groups, eq(groups.id, enrollments.groupId))
    .innerJoin(courses, eq(courses.id, groups.courseId));

/** First/last name; older accounts may only have `name` — split it once as a fallback. */
function nameOf(t: Pick<Target, "firstName" | "lastName" | "name">) {
  if (t.firstName || t.lastName) return { firstName: t.firstName ?? "", lastName: t.lastName ?? "" };
  const [first = "", ...rest] = t.name.trim().split(/\s+/);
  return { firstName: first, lastName: rest.join(" ") };
}

async function buildView(t: Target, audience: ProfileAudience): Promise<ProfileView> {
  const showPrivate = audience !== "classmate";
  const [[p], [stats], [cat], earned, team, rating] = await Promise.all([
    db.select().from(studentProfiles).where(eq(studentProfiles.userId, t.id)).limit(1),
    db.select({ xp: profileStats.xp }).from(profileStats).where(eq(profileStats.userId, t.id)).limit(1),
    db.select({ spec: userCats.spec }).from(userCats).where(eq(userCats.userId, t.id)).limit(1),
    db
      .select({ code: achievements.code, title: achievements.title, rarity: achievements.rarity, at: userAchievements.awardedAt })
      .from(userAchievements)
      .innerJoin(achievements, eq(achievements.id, userAchievements.achievementId))
      .where(eq(userAchievements.userId, t.id))
      .orderBy(desc(userAchievements.awardedAt)),
    myTeam(t.id),
    showPrivate ? ratingFor(t.id) : Promise.resolve(null),
  ]);
  const xp = stats?.xp ?? 0;
  const parsedCat = cat ? catSpec.safeParse(cat.spec) : null;
  return {
    audience,
    userId: audience === "teacher" ? t.id : null,
    nickname: t.nickname ?? "без ника",
    name: showPrivate ? nameOf(t) : null,
    group: t.group,
    course: t.course,
    cat: parsedCat?.success ? parsedCat.data : null,
    level: levelFor(xp).level,
    xp,
    skills: p?.skills ?? [],
    about: p?.about ?? "",
    achievements: earned,
    team: team?.name ?? null,
    rating,
    updatedAt: p?.updatedAt ?? null,
  };
}

export async function ownProfile(userId: string): Promise<ProfileView | null> {
  const [t] = await targetQuery().where(eq(user.id, userId)).limit(1);
  return t ? buildView(t, "self") : null;
}

/** Someone's profile by nickname, as `viewer` may see it — or null (missing or not allowed). */
export async function profileByNickname(viewer: Actor, nickname: string): Promise<ProfileView | null> {
  const [t] = await targetQuery()
    .where(and(eq(user.nickname, nickname), eq(user.role, "student")))
    .limit(1);
  if (!t) return null;
  if (t.id === viewer.id) return buildView(t, "self");
  if (viewer.role === "student") {
    const [mine] = await db
      .select({ courseId: groups.courseId })
      .from(enrollments)
      .innerJoin(groups, eq(groups.id, enrollments.groupId))
      .where(eq(enrollments.userId, viewer.id))
      .limit(1);
    return mine && mine.courseId === t.courseId ? buildView(t, "classmate") : null;
  }
  try {
    await assertTeachesGroup(viewer, t.groupId);
  } catch (e) {
    if (e instanceof TeamError) return null;
    throw e;
  }
  return buildView(t, "teacher");
}

/**
 * TC-01: the student edits their own profile. Only the owner can (teachers have no edit path),
 * the input is validated and normalised by `profileInput`, the name is kept in sync with Better
 * Auth's `name`, and the audit log records which fields changed — not their values.
 */
export async function updateProfile(actor: Actor, raw: unknown): Promise<ProfileInput> {
  if (actor.role !== "student") throw new TeamError("FORBIDDEN", "Профиль редактирует только сам студент");
  const next = profileInput.parse(raw);
  const [t] = await targetQuery().where(eq(user.id, actor.id)).limit(1);
  if (!t) throw new TeamError("NOT_FOUND", "Сначала нужно попасть в группу");

  return db.transaction(async (tx) => {
    // the row lock serialises two saves from two tabs, so the audit diff is against what's stored
    const [p] = await tx.select().from(studentProfiles).where(eq(studentProfiles.userId, actor.id)).for("update").limit(1);
    const [u] = await tx.select({ firstName: user.firstName, lastName: user.lastName, name: user.name }).from(user).where(eq(user.id, actor.id)).for("update");
    const before: ProfileInput = { ...nameOf(u), skills: p?.skills ?? [], about: p?.about ?? "" };
    const changed = changedFields(before, next);
    if (!changed.length) return next;
    const now = new Date();
    if (changed.includes("firstName") || changed.includes("lastName"))
      await tx
        .update(user)
        .set({ firstName: next.firstName, lastName: next.lastName, name: `${next.firstName} ${next.lastName}`, updatedAt: now })
        .where(eq(user.id, actor.id));
    await tx
      .insert(studentProfiles)
      .values({ userId: actor.id, skills: next.skills, about: next.about, updatedAt: now })
      .onConflictDoUpdate({ target: studentProfiles.userId, set: { skills: next.skills, about: next.about, updatedAt: now } });
    await tx.insert(auditLog).values({ actorId: actor.id, action: "profile.updated", entity: "user", entityId: actor.id, groupId: t.groupId, meta: { fields: changed } });
    return next;
  });
}
