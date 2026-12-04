// Modules & immutable versions, schedules, attempts, results, economy, cosmetics, teacher points.
import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { ModuleContent } from "@/content/schema";
import type { RunState } from "@/domain/scenario";
import type { QuizAnswer } from "@/domain/quiz";
import { user } from "./auth";
import { groups } from "./people";

const ts = (name: string) => timestamp(name, { withTimezone: true });

/* ───────── content ───────── */

export const modules = pgTable("modules", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  orderIdx: integer("order_idx").notNull().unique(),
  title: text("title").notNull(),
  currentVersionId: uuid("current_version_id"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** Published snapshot. Rows are immutable (DB trigger in a custom migration). */
export const moduleVersions = pgTable(
  "module_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    moduleId: uuid("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "restrict" }),
    versionNo: integer("version_no").notNull(),
    content: jsonb("content").$type<ModuleContent>().notNull(),
    contentSha256: text("content_sha256").notNull(),
    publishedBy: text("published_by").references(() => user.id, { onDelete: "set null" }),
    publishedAt: ts("published_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("module_versions_module_no").on(t.moduleId, t.versionNo)],
);

export const groupModuleSchedule = pgTable(
  "group_module_schedule",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    moduleId: uuid("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    opensAt: ts("opens_at"),
    deadlineAt: ts("deadline_at"),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.moduleId] })],
);

/* ───────── attempts ───────── */

export const attemptKind = pgEnum("attempt_kind", ["graded", "practice"]);
export const attemptStatus = pgEnum("attempt_status", ["in_progress", "submitted", "abandoned"]);

export const moduleAttempts = pgTable(
  "module_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    moduleId: uuid("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "restrict" }),
    moduleVersionId: uuid("module_version_id")
      .notNull()
      .references(() => moduleVersions.id, { onDelete: "restrict" }),
    kind: attemptKind("kind").notNull(),
    attemptNo: smallint("attempt_no"),
    status: attemptStatus("status").notNull().default("in_progress"),
    /** Seed for the quiz draw / option shuffle, so grading can recompute exactly what was shown. */
    seed: integer("seed").notNull(),
    theoryScore: smallint("theory_score"),
    scenarioScore: smallint("scenario_score"),
    quizScore: smallint("quiz_score"),
    totalScore: smallint("total_score"),
    /** false when a graded attempt was submitted after deadline + grace */
    counted: boolean("counted"),
    startedAt: ts("started_at").notNull().defaultNow(),
    submittedAt: ts("submitted_at"),
  },
  (t) => [
    check("graded_has_no", sql`(${t.kind} = 'graded') = (${t.attemptNo} IS NOT NULL)`),
    check("attempt_no_range", sql`${t.attemptNo} IS NULL OR ${t.attemptNo} BETWEEN 1 AND 3`),
    uniqueIndex("attempts_graded_no").on(t.userId, t.moduleId, t.attemptNo).where(sql`${t.kind} = 'graded'`),
    uniqueIndex("attempts_one_in_progress").on(t.userId, t.moduleId).where(sql`${t.status} = 'in_progress'`),
    index("attempts_user_module").on(t.userId, t.moduleId),
  ],
);

export const attemptTheory = pgTable("attempt_theory", {
  attemptId: uuid("attempt_id")
    .primaryKey()
    .references(() => moduleAttempts.id, { onDelete: "cascade" }),
  seen: jsonb("seen").$type<string[]>().notNull().default([]),
  /** interactive block id → was the FIRST answer correct */
  firstTry: jsonb("first_try").$type<Record<string, boolean>>().notNull().default({}),
});

export const scenarioRuns = pgTable("scenario_runs", {
  attemptId: uuid("attempt_id")
    .primaryKey()
    .references(() => moduleAttempts.id, { onDelete: "cascade" }),
  state: jsonb("state").$type<RunState>().notNull(),
  finishedAt: ts("finished_at"),
});

export const quizResponses = pgTable(
  "quiz_responses",
  {
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => moduleAttempts.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    answer: jsonb("answer").$type<QuizAnswer>().notNull(),
    correct: boolean("correct").notNull(),
  },
  (t) => [primaryKey({ columns: [t.attemptId, t.questionId] })],
);

/** Materialized best counted graded result per user & module. */
export const moduleResults = pgTable(
  "module_results",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    moduleId: uuid("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "restrict" }),
    bestAttemptId: uuid("best_attempt_id").references(() => moduleAttempts.id, { onDelete: "set null" }),
    bestScore: smallint("best_score").notNull(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.moduleId] })],
);

/* ───────── study rating: teacher points (ТЗ FR-07) ───────── */

export const scoreEvents = pgTable(
  "score_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    points: integer("points").notNull(),
    reason: text("reason").notNull(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("score_events_user").on(t.userId)],
);

/* ───────── game economy ───────── */

export const currency = pgEnum("currency", ["xp", "coin"]);

/** Append-only (UPDATE/DELETE blocked by trigger). dedupe_key makes every award idempotent. */
export const ledger = pgTable(
  "ledger",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    currency: currency("currency").notNull(),
    amount: integer("amount").notNull(),
    reason: text("reason").notNull(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("ledger_user").on(t.userId)],
);

export const profileStats = pgTable(
  "profile_stats",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    xp: integer("xp").notNull().default(0),
    coins: integer("coins").notNull().default(0),
    /** when the current xp total was reached — leaderboard tie-break */
    xpReachedAt: ts("xp_reached_at").notNull().defaultNow(),
  },
  (t) => [check("coins_non_negative", sql`${t.coins} >= 0`), check("xp_non_negative", sql`${t.xp} >= 0`), index("profile_stats_xp").on(t.xp)],
);

export const rarity = pgEnum("rarity", ["common", "rare", "epic"]);
export const skinSlot = pgEnum("skin_slot", ["body", "head", "eyes", "neck", "back", "tail"]);
export const skinSource = pgEnum("skin_source", ["default", "shop", "achievement"]);

export const skins = pgTable(
  "skins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    title: text("title").notNull(),
    slot: skinSlot("slot").notNull(),
    rarity: rarity("rarity").notNull().default("common"),
    source: skinSource("source").notNull(),
    priceCoins: integer("price_coins"),
    /** key of a voxel accessory registered in code (admins can't author 3D models in v1) */
    modelKey: text("model_key").notNull(),
  },
  (t) => [
    check("shop_has_price", sql`(${t.source} = 'shop') = (${t.priceCoins} IS NOT NULL)`),
  ],
);

export const achievements = pgTable("achievements", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  rarity: rarity("rarity").notNull().default("common"),
  rewardSkinId: uuid("reward_skin_id").references(() => skins.id, { onDelete: "set null" }),
});

export const userAchievements = pgTable(
  "user_achievements",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    achievementId: uuid("achievement_id")
      .notNull()
      .references(() => achievements.id, { onDelete: "cascade" }),
    /** the action that earned it («пришито» к действию) */
    sourceRef: text("source_ref"),
    awardedAt: ts("awarded_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.achievementId] })],
);

export const userSkins = pgTable(
  "user_skins",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    skinId: uuid("skin_id")
      .notNull()
      .references(() => skins.id, { onDelete: "cascade" }),
    acquiredVia: skinSource("acquired_via").notNull(),
    acquiredAt: ts("acquired_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.skinId] })],
);

export const userEquipped = pgTable(
  "user_equipped",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    slot: skinSlot("slot").notNull(),
    skinId: uuid("skin_id")
      .notNull()
      .references(() => skins.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.slot] })],
);

/** The student's own voxel cat (breed, coat, eyes) — validated CatSpec JSON. */
export const userCats = pgTable("user_cats", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  spec: jsonb("spec").$type<Record<string, unknown>>().notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});
