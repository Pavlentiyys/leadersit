import "server-only";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { ACHIEVEMENTS, achievementsForLevel, type AchievementCode, type Rarity } from "@/domain/cosmetics";
import { levelFor } from "@/domain/economy";
import { isAccessoryKey, type AccessoryKey } from "@/lib/voxel/accessories";
import { db } from "@/server/db";
import { achievements, moduleAttempts, modules, profileStats, skins, teamMembers, teams, userAchievements, userSkins } from "@/server/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Exec = typeof db | Tx;

export type UnlockedAchievement = {
  code: string;
  title: string;
  description: string;
  rarity: Rarity;
  /** the skin it granted (already in the wardrobe) */
  skin: { code: AccessoryKey; title: string } | null;
};

/**
 * Award an achievement once. The (user, achievement) primary key makes this idempotent and safe
 * under concurrency: only the call that actually inserts the row gets it back, so a reward skin is
 * granted at most once and «new achievement» is shown once. Unknown codes (catalogue not seeded)
 * are ignored rather than failing the action they ride on.
 */
export async function award(userId: string, code: AchievementCode, sourceRef: string | null, exec: Exec = db): Promise<UnlockedAchievement | null> {
  const [ach] = await exec.select().from(achievements).where(eq(achievements.code, code)).limit(1);
  if (!ach) return null;
  const inserted = await exec
    .insert(userAchievements)
    .values({ userId, achievementId: ach.id, sourceRef })
    .onConflictDoNothing()
    .returning({ userId: userAchievements.userId });
  if (inserted.length === 0) return null;

  let skin: UnlockedAchievement["skin"] = null;
  if (ach.rewardSkinId) {
    const [s] = await exec.select({ id: skins.id, code: skins.code, title: skins.title }).from(skins).where(eq(skins.id, ach.rewardSkinId)).limit(1);
    if (s) {
      await exec.insert(userSkins).values({ userId, skinId: s.id, acquiredVia: "achievement" }).onConflictDoNothing();
      if (isAccessoryKey(s.code)) skin = { code: s.code, title: s.title };
    }
  }
  return { code: ach.code, title: ach.title, description: ach.description, rarity: ach.rarity, skin };
}

/** Award several in order; returns only the newly unlocked ones. */
export async function awardMany(userId: string, codes: AchievementCode[], sourceRef: string | null, exec: Exec = db): Promise<UnlockedAchievement[]> {
  const out: UnlockedAchievement[] = [];
  for (const code of codes) {
    const got = await award(userId, code, sourceRef, exec);
    if (got) out.push(got);
  }
  return out;
}

/**
 * Catch up on achievements earned before they existed (levels already reached, teams already
 * formed). Idempotent; run by the seed. Returns how many were newly awarded.
 */
export async function backfillAchievements(): Promise<number> {
  let n = 0;
  for (const s of await db.select({ userId: profileStats.userId, xp: profileStats.xp }).from(profileStats)) {
    const level = levelFor(s.xp).level;
    n += (await awardMany(s.userId, achievementsForLevel(level), `level:${level}`)).length;
  }
  const formed = await db
    .select({ userId: teamMembers.userId, teamId: teamMembers.teamId })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(ne(teams.status, "forming"));
  for (const m of formed) if (await award(m.userId, "team-cat", `team:${m.teamId}`)) n++;
  return n;
}

/* ───────── gallery ───────── */

export type GalleryItem = {
  code: string;
  title: string;
  description: string;
  rarity: Rarity;
  reward: { code: string; title: string } | null;
  earned: { at: Date; source: string | null } | null;
};

/** Every achievement of the course, earned ones with date and what earned them; catalogue order. */
export async function achievementGallery(userId: string): Promise<GalleryItem[]> {
  const rows = await db
    .select({ a: achievements, skinCode: skins.code, skinTitle: skins.title })
    .from(achievements)
    .leftJoin(skins, eq(skins.id, achievements.rewardSkinId));
  const mine = await db.select().from(userAchievements).where(eq(userAchievements.userId, userId));
  const labels = await sourceLabels(userId, mine.map((m) => m.sourceRef));
  const order = (code: string) => {
    const i = ACHIEVEMENTS.findIndex((a) => a.code === code);
    return i < 0 ? ACHIEVEMENTS.length : i;
  };
  return rows
    .sort((x, y) => order(x.a.code) - order(y.a.code))
    .map(({ a, skinCode, skinTitle }) => {
      const got = mine.find((m) => m.achievementId === a.id);
      return {
        code: a.code,
        title: a.title,
        description: a.description,
        rarity: a.rarity,
        reward: skinCode && skinTitle ? { code: skinCode, title: skinTitle } : null,
        earned: got ? { at: got.awardedAt, source: got.sourceRef ? (labels.get(got.sourceRef) ?? null) : null } : null,
      };
    });
}

/** "attempt:<id>" → «модуль «…»», "team:<id>" → «команда «…»» — only for the student's own refs. */
async function sourceLabels(userId: string, refs: (string | null)[]) {
  const out = new Map<string, string>();
  for (const r of refs) if (r && /^level:\d+$/.test(r)) out.set(r, `уровень ${r.slice(6)}`);
  const ids = (prefix: string) => refs.flatMap((r) => (r?.startsWith(prefix) ? [r.slice(prefix.length)] : [])).filter((s) => /^[0-9a-f-]{36}$/i.test(s));
  const attemptIds = ids("attempt:");
  if (attemptIds.length) {
    const rows = await db
      .select({ id: moduleAttempts.id, title: modules.title })
      .from(moduleAttempts)
      .innerJoin(modules, eq(modules.id, moduleAttempts.moduleId))
      .where(and(inArray(moduleAttempts.id, attemptIds), eq(moduleAttempts.userId, userId)));
    for (const r of rows) out.set(`attempt:${r.id}`, `модуль «${r.title}»`);
  }
  const teamIds = ids("team:");
  if (teamIds.length) {
    const rows = await db.select({ id: teams.id, name: teams.name }).from(teams).where(inArray(teams.id, teamIds)).orderBy(asc(teams.name));
    for (const r of rows) out.set(`team:${r.id}`, `команда «${r.name}»`);
  }
  return out;
}
