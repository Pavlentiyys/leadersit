import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { db } from "@/server/db";
import { auditLog, courses, enrollments, groups, groupTeachers, studentProfiles, user } from "@/server/db/schema";
import { ownProfile, profileByNickname, updateProfile } from "./profile";
import { TeamError, type Actor } from "./teams";

const run = randomUUID().slice(0, 8);
const me: Actor = { id: `pm-${run}`, role: "student" };
const mate: Actor = { id: `pc-${run}`, role: "student" }; // another group, same course
const outsider: Actor = { id: `po-${run}`, role: "student" }; // another course
const teacher: Actor = { id: `pt-${run}`, role: "teacher" }; // teaches my group
const stranger: Actor = { id: `px-${run}`, role: "teacher" }; // teaches only the mate's group
const admin: Actor = { id: `pa-${run}`, role: "admin" };
const ids = [me, mate, outsider, teacher, stranger, admin].map((a) => a.id);
let myGroup = "";
let mateGroup = "";
let otherGroup = "";
let otherCourse = "";

beforeAll(async () => {
  const [c] = await db.select().from(courses).limit(1);
  [{ id: otherCourse }] = await db.insert(courses).values({ title: `Другой курс ${run}`, semester: "2027-весна" }).returning();
  [{ id: myGroup }] = await db.insert(groups).values({ courseId: c.id, name: `PR-A ${run}` }).returning();
  [{ id: mateGroup }] = await db.insert(groups).values({ courseId: c.id, name: `PR-B ${run}` }).returning();
  [{ id: otherGroup }] = await db.insert(groups).values({ courseId: otherCourse, name: `PR-X ${run}` }).returning();
  await db.insert(user).values([
    { id: me.id, name: "Анна Иванова", firstName: "Анна", lastName: "Иванова", email: `${me.id}@test.local`, emailVerified: true, role: "student", nickname: me.id },
    // an older account: only Better Auth's `name`, no first/last — the profile splits it
    { id: mate.id, name: "Борис Петров", email: `${mate.id}@test.local`, emailVerified: true, role: "student", nickname: mate.id },
    { id: outsider.id, name: "Вера Сидорова", email: `${outsider.id}@test.local`, emailVerified: true, role: "student", nickname: outsider.id },
    { id: teacher.id, name: "Препод", email: `${teacher.id}@test.local`, emailVerified: true, role: "teacher", nickname: teacher.id },
    { id: stranger.id, name: "Чужой препод", email: `${stranger.id}@test.local`, emailVerified: true, role: "teacher", nickname: stranger.id },
    { id: admin.id, name: "Админ", email: `${admin.id}@test.local`, emailVerified: true, role: "admin", nickname: admin.id },
  ]);
  await db.insert(enrollments).values([
    { userId: me.id, groupId: myGroup },
    { userId: mate.id, groupId: mateGroup },
    { userId: outsider.id, groupId: otherGroup },
  ]);
  await db.insert(groupTeachers).values([
    { groupId: myGroup, teacherId: teacher.id },
    { groupId: mateGroup, teacherId: stranger.id },
  ]);
});

afterAll(async () => {
  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table audit_log disable trigger audit_log_append_only`);
    await tx.delete(auditLog).where(inArray(auditLog.groupId, [myGroup, mateGroup, otherGroup]));
    await tx.delete(user).where(inArray(user.id, ids));
    await tx.delete(groups).where(inArray(groups.id, [myGroup, mateGroup, otherGroup]));
    await tx.delete(courses).where(eq(courses.id, otherCourse));
    await tx.execute(sql`alter table audit_log enable trigger audit_log_append_only`);
  });
});

const input = { firstName: "Анна", lastName: "Иванова", skills: ["SQL", " sql ", "Figma"], about: "Люблю данные" };
const myLogs = () => db.select().from(auditLog).where(and(eq(auditLog.actorId, me.id), eq(auditLog.action, "profile.updated")));

describe("profile (FR-02, TC-01, TC-10)", () => {
  it("an empty profile reads fine: the name, group and course, no skills yet", async () => {
    const v = await ownProfile(me.id);
    expect(v).toMatchObject({ audience: "self", nickname: me.id, name: { firstName: "Анна", lastName: "Иванова" }, group: `PR-A ${run}`, skills: [], about: "", updatedAt: null });
    expect(typeof v?.rating).toBe("number");
    expect((await ownProfile(mate.id))?.name).toEqual({ firstName: "Борис", lastName: "Петров" });
  });

  it("TC-01: the student saves, the input is normalised, and a fresh read returns it (TC-10)", async () => {
    const saved = await updateProfile(me, input);
    expect(saved.skills).toEqual(["SQL", "Figma"]);
    const v = await ownProfile(me.id); // a new read = what a later sign-in shows
    expect(v).toMatchObject({ skills: ["SQL", "Figma"], about: "Люблю данные" });
    expect(v?.updatedAt).toBeInstanceOf(Date);
  });

  it("a name change updates Better Auth's name too and is logged without values", async () => {
    await updateProfile(me, { ...input, firstName: "Анна-Мария" });
    const [u] = await db.select().from(user).where(eq(user.id, me.id));
    expect(u).toMatchObject({ firstName: "Анна-Мария", lastName: "Иванова", name: "Анна-Мария Иванова" });
    const logs = await myLogs();
    expect(logs.map((l) => l.meta)).toEqual([{ fields: ["skills", "about"] }, { fields: ["firstName"] }].map((m) => expect.objectContaining(m)));
    expect(JSON.stringify(logs)).not.toContain("Анна-Мария"); // fields only, never the values
    expect(logs.every((l) => l.groupId === myGroup)).toBe(true);
  });

  it("saving the same thing again writes nothing to the log", async () => {
    const before = (await myLogs()).length;
    await updateProfile(me, { ...input, firstName: " Анна-Мария ", skills: ["SQL", "Figma"] });
    expect(await myLogs()).toHaveLength(before);
  });

  it("invalid input is rejected and nothing changes", async () => {
    await expect(updateProfile(me, { ...input, skills: Array.from({ length: 9 }, (_, i) => `s${i}`) })).rejects.toBeInstanceOf(ZodError);
    await expect(updateProfile(me, { ...input, firstName: "<script>" })).rejects.toBeInstanceOf(ZodError);
    await expect(updateProfile(me, { ...input, about: "я".repeat(281) })).rejects.toBeInstanceOf(ZodError);
    const v = await ownProfile(me.id);
    expect(v?.name?.firstName).toBe("Анна-Мария");
    expect(v?.skills).toEqual(["SQL", "Figma"]);
  });

  it("the DB itself refuses more than 8 skills or a long «о себе»", async () => {
    await expect(db.update(studentProfiles).set({ skills: Array.from({ length: 9 }, (_, i) => `s${i}`) }).where(eq(studentProfiles.userId, me.id))).rejects.toThrow();
    await expect(db.update(studentProfiles).set({ about: "я".repeat(281) }).where(eq(studentProfiles.userId, me.id))).rejects.toThrow();
  });

  it("only a student edits, and only their own profile — teachers have no edit path", async () => {
    await expect(updateProfile(teacher, input)).rejects.toBeInstanceOf(TeamError);
    await expect(updateProfile(admin, input)).rejects.toBeInstanceOf(TeamError);
    // the id comes from the actor: a forged userId in the payload is dropped by the schema
    await updateProfile(mate, { firstName: "Борис", lastName: "Петров", skills: ["Python"], about: "", userId: me.id });
    expect((await ownProfile(me.id))?.skills).toEqual(["SQL", "Figma"]);
    expect((await ownProfile(mate.id))?.skills).toEqual(["Python"]);
  });

  it("two saves at once both land, one after the other, with two log rows", async () => {
    const before = (await myLogs()).length;
    await Promise.all([updateProfile(me, { ...input, firstName: "Анна-Мария", about: "версия A" }), updateProfile(me, { ...input, firstName: "Анна-Мария", about: "версия B" })]);
    expect(["версия A", "версия B"]).toContain((await ownProfile(me.id))?.about);
    expect(await myLogs()).toHaveLength(before + 2);
  });

  it("a classmate of the course sees skills and «о себе», never the name or rating", async () => {
    const v = await profileByNickname(mate, me.id);
    expect(v).toMatchObject({ audience: "classmate", nickname: me.id, skills: ["SQL", "Figma"], name: null, rating: null });
    expect(JSON.stringify(v)).not.toMatch(/Иванова|@test\.local/);
  });

  it("a student of another course, or a teacher of another group, gets nothing — same as a missing nickname", async () => {
    expect(await profileByNickname(outsider, me.id)).toBeNull();
    expect(await profileByNickname(stranger, me.id)).toBeNull();
    expect(await profileByNickname(me, "nobody-here")).toBeNull();
    expect(await profileByNickname(me, teacher.id)).toBeNull(); // only student profiles exist
  });

  it("the group's teacher and an admin see the full profile; my own nickname opens as self", async () => {
    const t = await profileByNickname(teacher, me.id);
    expect(t).toMatchObject({ audience: "teacher", name: { firstName: "Анна-Мария", lastName: "Иванова" } });
    expect(t?.rating).not.toBeNull();
    expect(await profileByNickname(admin, me.id)).toMatchObject({ audience: "teacher" });
    expect(await profileByNickname(me, me.id)).toMatchObject({ audience: "self" });
  });
});
