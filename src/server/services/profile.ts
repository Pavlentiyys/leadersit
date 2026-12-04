import "server-only";
import { eq } from "drizzle-orm";
import { levelFor } from "@/domain/economy";
import { db } from "@/server/db";
import { profileStats } from "@/server/db/schema";

export async function getHud(userId: string) {
  const [s] = await db.select().from(profileStats).where(eq(profileStats.userId, userId)).limit(1);
  const xp = s?.xp ?? 0;
  return { xp, coins: s?.coins ?? 0, ...levelFor(xp) };
}
