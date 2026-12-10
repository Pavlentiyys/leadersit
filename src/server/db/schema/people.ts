// Courses, study groups, teachers, enrollments, invite codes, personal-data consents.
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

export const courses = pgTable("courses", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  semester: text("semester").notNull(), // e.g. "2027-весна"
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  courseId: uuid("course_id")
    .notNull()
    .references(() => courses.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const groupTeachers = pgTable(
  "group_teachers",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.teacherId] }), index("group_teachers_teacher_idx").on(t.teacherId)],
);

/** One student belongs to exactly one group. */
export const enrollments = pgTable(
  "enrollments",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "restrict" }),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("enrollments_group_idx").on(t.groupId)],
);

export const inviteCodes = pgTable(
  "invite_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    maxUses: integer("max_uses").notNull().default(40),
    uses: integer("uses").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("invite_uses_le_max", sql`${t.uses} <= ${t.maxUses}`)],
);

/** 152-ФЗ: separate, explicit consent record per user and policy version. */
export const pdConsents = pgTable(
  "pd_consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    policyVersion: text("policy_version").notNull(),
    textSha256: text("text_sha256").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  },
  (t) => [index("pd_consents_user_idx").on(t.userId)],
);

/**
 * FR-02: the student's own profile — skills and a short "about". The name lives on `user`
 * (first_name / last_name). Limits mirror `profileInput` in src/domain/profile.ts.
 */
export const studentProfiles = pgTable(
  "student_profiles",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    skills: text("skills").array().notNull().default(sql`'{}'::text[]`),
    about: text("about").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("student_profiles_skills_max", sql`coalesce(cardinality(${t.skills}), 0) <= 8`),
    check("student_profiles_about_max", sql`char_length(${t.about}) <= 280`),
  ],
);
