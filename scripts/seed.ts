// Idempotent seed: course, demo group + invite code, admin, teacher, demo students.
// Run with: yarn db:seed   (uses --conditions=react-server so `server-only` imports resolve)
import "dotenv/config";
import { eq } from "drizzle-orm";
import { PD_CONSENT_SHA256, PD_POLICY_VERSION } from "@/content/legal";
import { auth, type Role } from "@/server/auth";
import { db } from "@/server/db";
import { demoMode } from "@/server/env";
import { publishModule } from "@/server/services/content";
import { backfillAchievements } from "@/server/services/achievements";
import { syncCosmeticsCatalog } from "@/server/services/shop";
import { DEMO_PASSWORD } from "@/lib/demo";
import { m1 } from "@/content/seed/m1";
import { m2 } from "@/content/seed/m2";
import { courses, enrollments, groups, groupTeachers, inviteCodes, pdConsents, user } from "@/server/db/schema";

/** On a public deployment the admin gets an account only with a password of its own, never the sample one. */
const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? (process.env.VERCEL ? null : "admin-password-123");

async function ensureUser(opts: { email: string; password: string; firstName: string; lastName: string; nickname: string; role: Role }) {
  const [existing] = await db.select().from(user).where(eq(user.email, opts.email)).limit(1);
  let id = existing?.id;
  if (!id) {
    const res = await auth.api.signUpEmail({
      body: { email: opts.email, password: opts.password, name: `${opts.firstName} ${opts.lastName}` },
    });
    id = res.user.id;
  }
  await db
    .update(user)
    .set({ role: opts.role, emailVerified: true, firstName: opts.firstName, lastName: opts.lastName, nickname: opts.nickname })
    .where(eq(user.id, id));
  return id;
}

async function main() {
  // the Vercel build runs this on every deployment; sample people belong on the demo stand only
  if (process.env.VERCEL && !demoMode) return console.log("not a demo stand (DEMO_MODE): nothing to seed");
  let [course] = await db.select().from(courses).limit(1);
  if (!course) [course] = await db.insert(courses).values({ title: "Лидерство в IT", semester: "2027-весна" }).returning();

  let [group] = await db.select().from(groups).where(eq(groups.name, "Демо-группа")).limit(1);
  if (!group) [group] = await db.insert(groups).values({ courseId: course.id, name: "Демо-группа" }).returning();

  await db.insert(inviteCodes).values({ code: "DEMO-2027", groupId: group.id, maxUses: 200 }).onConflictDoNothing();

  if (adminPassword) {
    await ensureUser({
      email: process.env.SEED_ADMIN_EMAIL ?? "admin@kotlid.local",
      password: adminPassword,
      firstName: "Админ",
      lastName: "Котлида",
      nickname: "admin",
      role: "admin",
    });
  } else console.warn("SEED_ADMIN_PASSWORD is not set: no admin account");

  const teacherId = await ensureUser({
    email: "teacher@kotlid.local",
    password: DEMO_PASSWORD,
    firstName: "Мария",
    lastName: "Преподавательская",
    nickname: "teacher",
    role: "teacher",
  });
  await db.insert(groupTeachers).values({ groupId: group.id, teacherId }).onConflictDoNothing();

  const students = [
    { email: "student1@kotlid.local", firstName: "Анна", lastName: "Иванова", nickname: "анна_лид" },
    { email: "student2@kotlid.local", firstName: "Борис", lastName: "Петров", nickname: "boris_dev" },
    { email: "student3@kotlid.local", firstName: "Вера", lastName: "Сидорова", nickname: "vera_qa" },
  ];
  for (const s of students) {
    const id = await ensureUser({ ...s, password: DEMO_PASSWORD, role: "student" });
    await db.insert(enrollments).values({ userId: id, groupId: group.id }).onConflictDoNothing();
    const [consent] = await db.select({ id: pdConsents.id }).from(pdConsents).where(eq(pdConsents.userId, id)).limit(1);
    if (!consent) await db.insert(pdConsents).values({ userId: id, policyVersion: PD_POLICY_VERSION, textSha256: PD_CONSENT_SHA256 });
  }

  const [admin] = await db.select({ id: user.id }).from(user).where(eq(user.role, "admin")).limit(1);
  for (const mod of [m1, m2]) {
    const r = await publishModule(mod, admin?.id ?? null);
    console.log(`module ${mod.slug}: v${r.versionNo}${r.changed ? " published" : " unchanged"}`);
  }

  const cat = await syncCosmeticsCatalog();
  console.log(`cosmetics: ${cat.skins} skins, ${cat.achievements} achievements; backfilled ${await backfillAchievements()} awards`);

  console.log("seed done. Invite code: DEMO-2027; demo password:", DEMO_PASSWORD);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
