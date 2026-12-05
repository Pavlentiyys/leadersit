import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildIslands, catIsland } from "@/domain/map";
import { db } from "@/server/db";
import { courses, enrollments, groupModuleSchedule, groups, moduleAttempts, moduleResults, modules, user } from "@/server/db/schema";
import { listModules } from "./attempts";

// The 3D map draws whatever listModules says: these tests pin the server facts it relies on
// (locks, the `completed` flag, best score) and where the cat ends up.
const run = randomUUID().slice(0, 8);
const uid = `map-${run}`;
let groupId = "";
let m1 = { id: "", versionId: "" };
let m2 = { id: "", versionId: "" };
const now = new Date("2027-02-10T10:00:00Z");

async function islandsNow() {
  const mods = await listModules(uid, now);
  const islands = buildIslands(mods);
  return { mods, islands, cat: catIsland(islands, mods) };
}

beforeAll(async () => {
  const [c] = await db.select().from(courses).limit(1);
  const mods = await db.select({ id: modules.id, slug: modules.slug, versionId: modules.currentVersionId }).from(modules);
  const s = mods.find((m) => m.slug === "styles");
  const o = mods.find((m) => m.slug === "one-on-one");
  if (!c || !s?.versionId || !o?.versionId) throw new Error("Run `yarn db:seed` first (M1 and M2 must be published)");
  m1 = { id: s.id, versionId: s.versionId };
  m2 = { id: o.id, versionId: o.versionId };
  [{ id: groupId }] = await db.insert(groups).values({ courseId: c.id, name: `MAP ${run}` }).returning();
  await db.insert(user).values({ id: uid, name: "Тест Карта", email: `${uid}@test.local`, emailVerified: true, role: "student", nickname: uid });
  await db.insert(enrollments).values({ userId: uid, groupId });
});

afterAll(async () => {
  await db.delete(user).where(eq(user.id, uid));
  await db.delete(groups).where(inArray(groups.id, [groupId]));
});

describe("island map facts from listModules (real Postgres)", () => {
  it("a new student: M1 open with the cat on it, M2 locked behind M1, the rest «скоро»", async () => {
    const { mods, islands, cat } = await islandsNow();
    expect(mods.find((m) => m.slug === "styles")).toMatchObject({ completed: false, best: null, access: { state: "open" } });
    expect(islands[0]).toMatchObject({ slug: "styles", state: "open" });
    expect(islands[1]).toMatchObject({ slug: "one-on-one", state: "locked", status: "Сначала пройди модуль 1" });
    expect(islands.slice(mods.length).every((i) => i.state === "soon" && i.slug === null)).toBe(true);
    expect(cat).toBe(0);
  });

  it("an attempt in progress does not complete the island", async () => {
    await db.insert(moduleAttempts).values({ userId: uid, moduleId: m1.id, moduleVersionId: m1.versionId, kind: "graded", attemptNo: 1, status: "in_progress", seed: 1 });
    const { mods, islands, cat } = await islandsNow();
    expect(mods[0].completed).toBe(false);
    expect(islands[0]).toMatchObject({ state: "open", status: "Попытка в процессе" });
    expect(islands[1].state).toBe("locked");
    expect(cat).toBe(0);
  });

  it("a submitted graded attempt completes M1 (with its best score) and moves the cat to M2", async () => {
    const [a] = await db.update(moduleAttempts).set({ status: "submitted", totalScore: 72 }).where(eq(moduleAttempts.userId, uid)).returning({ id: moduleAttempts.id });
    await db.insert(moduleResults).values({ userId: uid, moduleId: m1.id, bestAttemptId: a.id, bestScore: 72 });
    const { mods, islands, cat } = await islandsNow();
    expect(mods[0].completed).toBe(true);
    expect(islands[0]).toMatchObject({ state: "done", best: 72, status: "Пройден · лучший балл 72" });
    expect(islands[1]).toMatchObject({ state: "open" });
    expect(cat).toBe(1);
  });

  it("a future open date for the group locks M2 again; the cat waits on the last finished island", async () => {
    await db.insert(groupModuleSchedule).values({ groupId, moduleId: m2.id, opensAt: new Date("2027-03-01T09:00:00Z") });
    const { islands, cat } = await islandsNow();
    expect(islands[1]).toMatchObject({ state: "locked", status: "Откроется 1 марта" });
    expect(cat).toBe(0);
  });
});
