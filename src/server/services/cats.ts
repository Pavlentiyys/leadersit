import "server-only";
import { eq } from "drizzle-orm";
import { catSpec, type CatSpec } from "@/lib/voxel/cat";
import { db } from "@/server/db";
import { userCats } from "@/server/db/schema";

export async function getCat(userId: string): Promise<CatSpec | null> {
  const [row] = await db.select({ spec: userCats.spec }).from(userCats).where(eq(userCats.userId, userId)).limit(1);
  if (!row) return null;
  const parsed = catSpec.safeParse(row.spec);
  return parsed.success ? parsed.data : null;
}

export async function saveCat(userId: string, input: unknown): Promise<CatSpec> {
  const spec = catSpec.parse(input); // only validated specs are stored — avatars are rendered from them
  await db
    .insert(userCats)
    .values({ userId, spec })
    .onConflictDoUpdate({ target: userCats.userId, set: { spec, updatedAt: new Date() } });
  return spec;
}
