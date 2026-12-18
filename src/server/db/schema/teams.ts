// ТЗ team stage: teams, membership & requests, Kanban tasks with event history, comments, chat, audit log.
import { sql } from "drizzle-orm";
import { boolean, check, customType, index, integer, jsonb, pgEnum, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { groups } from "./people";

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const teamStatus = pgEnum("team_status", ["forming", "active", "needs_adjustment"]);
export const requestStatus = pgEnum("request_status", ["pending", "approved", "rejected", "withdrawn"]);
export const taskStatus = pgEnum("task_status", ["backlog", "todo", "in_progress", "review", "done"]);

export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  groupId: uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  status: teamStatus("status").notNull().default("forming"),
  leaderId: text("leader_id").references(() => user.id, { onDelete: "set null" }),
  taskSeq: integer("task_seq").notNull().default(0),
  /** FR-14: set = the teacher froze the team's board and membership (the chat stays open) */
  lockedAt: ts("locked_at"),
  lockedBy: text("locked_by").references(() => user.id, { onDelete: "set null" }),
  lockReason: text("lock_reason"),
  /**
   * The secret in the team's invite link (/team/join/<token>): a classmate who opens it joins at
   * once, no request. 32 hex chars from a random UUID; the leader can reset it to kill old links.
   */
  inviteToken: text("invite_token")
    .notNull()
    .unique()
    .default(sql`replace(gen_random_uuid()::text, '-', '')`),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** One team per student within the course (user_id unique). */
export const teamMembers = pgTable(
  "team_members",
  {
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    teamRole: text("team_role").notNull().default("участник"),
    joinedAt: ts("joined_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("team_members_one_team").on(t.userId), index("team_members_team").on(t.teamId)],
);

export const teamJoinRequests = pgTable(
  "team_join_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: requestStatus("status").notNull().default("pending"),
    decidedBy: text("decided_by").references(() => user.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: ts("created_at").notNull().defaultNow(),
    decidedAt: ts("decided_at"),
  },
  (t) => [index("join_requests_team").on(t.teamId)],
);

/* ───────── sprints and Scrum ceremonies (FR-13) ───────── */

export const sprintStatus = pgEnum("sprint_status", ["planning", "active", "closed"]);

/**
 * A team's sprint: planning → active → closed. The ceremonies' results live on the row —
 * planning notes, the review, the retrospective — and a closed sprint is never edited again.
 * At most one sprint per team is not closed.
 */
export const sprints = pgTable(
  "sprints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    /** within the team: Спринт 1, 2… */
    number: integer("number").notNull(),
    name: text("name").notNull(),
    goal: text("goal").notNull().default(""),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    status: sprintStatus("status").notNull().default("planning"),
    scrumMasterId: text("scrum_master_id").references(() => user.id, { onDelete: "set null" }),
    planningNotes: text("planning_notes").notNull().default(""),
    reviewNotes: text("review_notes").notNull().default(""),
    retroWell: text("retro_well").notNull().default(""),
    retroImprove: text("retro_improve").notNull().default(""),
    retroActions: text("retro_actions").notNull().default(""),
    /** at close: how many tasks were in the sprint and how many of them were done */
    committed: integer("committed"),
    completed: integer("completed"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    startedAt: ts("started_at"),
    closedAt: ts("closed_at"),
  },
  (t) => [
    check("sprints_dates", sql`${t.endsAt} >= ${t.startsAt}`),
    check("sprints_closed", sql`(${t.status} = 'closed') = (${t.closedAt} IS NOT NULL)`),
    uniqueIndex("sprints_team_number").on(t.teamId, t.number),
    uniqueIndex("sprints_one_open").on(t.teamId).where(sql`${t.status} <> 'closed'`),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    /** human id within the team: #1, #2… */
    number: integer("number").notNull(),
    /** FR-13: the sprint the task was planned into; unfinished tasks leave it when the sprint closes */
    sprintId: uuid("sprint_id").references(() => sprints.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: taskStatus("status").notNull().default("backlog"),
    assigneeId: text("assignee_id").references(() => user.id, { onDelete: "set null" }),
    deadline: ts("deadline"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    /** FR-14: a single task frozen by the teacher */
    lockedAt: ts("locked_at"),
    lockedBy: text("locked_by").references(() => user.id, { onDelete: "set null" }),
    lockReason: text("lock_reason"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tasks_team_number").on(t.teamId, t.number), index("tasks_team_status").on(t.teamId, t.status), index("tasks_sprint").on(t.sprintId)],
);

/** Every change to a task is its own event (ТЗ 5.1, FR-08). Append-only by trigger. */
export const taskEvents = pgTable(
  "task_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(), // created | moved | edited | assigned | commented | attached | detached | locked | unlocked
    fromStatus: taskStatus("from_status"),
    toStatus: taskStatus("to_status"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("task_events_task").on(t.taskId)],
);

export const taskComments = pgTable(
  "task_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("task_comments_task").on(t.taskId)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("messages_team_time").on(t.teamId, t.createdAt)],
);

/* ───────── attachments (FR-09) ───────── */

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** A file on exactly one task or one chat message. The bytes live apart, in `attachment_blobs`. */
export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    messageId: uuid("message_id").references(() => messages.id, { onDelete: "cascade" }),
    uploaderId: text("uploader_id").references(() => user.id, { onDelete: "set null" }),
    fileName: text("file_name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    check("attachments_one_owner", sql`(${t.taskId} IS NULL) <> (${t.messageId} IS NULL)`),
    check("attachments_size", sql`${t.size} > 0`),
    index("attachments_team").on(t.teamId),
    index("attachments_task").on(t.taskId),
    index("attachments_message").on(t.messageId),
  ],
);

/** File contents (src/server/storage.ts is the only reader and writer). */
export const attachmentBlobs = pgTable("attachment_blobs", {
  attachmentId: uuid("attachment_id")
    .primaryKey()
    .references(() => attachments.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
});

/* ───────── peer-review (FR-12) ───────── */

export const peerScope = pgEnum("peer_scope", ["team", "group"]);

/** A round with the rules the teacher set for it. At most one open round per group. */
export const peerRounds = pgTable(
  "peer_rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** team = everyone reviews their teammates; group = everyone gets `perStudent` classmates */
    scope: peerScope("scope").notNull(),
    perStudent: smallint("per_student").notNull().default(2),
    /** students see reviews without the author's name (the teacher always sees it) */
    anonymous: boolean("anonymous").notNull().default(true),
    /** rating points for whoever submitted all their reviews; 0 = reviews don't touch the rating */
    bonusPoints: smallint("bonus_points").notNull().default(0),
    deadlineAt: ts("deadline_at"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    /** set = closed: no more edits, recipients see their reviews */
    closedAt: ts("closed_at"),
  },
  (t) => [
    check("peer_bonus_range", sql`${t.bonusPoints} BETWEEN 0 AND 10`),
    check("peer_per_student_range", sql`${t.perStudent} BETWEEN 1 AND 5`),
    uniqueIndex("peer_rounds_one_open").on(t.groupId).where(sql`${t.closedAt} IS NULL`),
  ],
);

/** One assigned review: created empty when the round opens, filled in by its author. */
export const peerReviews = pgTable(
  "peer_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roundId: uuid("round_id")
      .notNull()
      .references(() => peerRounds.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    targetId: text("target_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    scores: jsonb("scores").$type<Record<string, number>>(),
    comment: text("comment"),
    submittedAt: ts("submitted_at"),
  },
  (t) => [
    check("peer_not_self", sql`${t.authorId} <> ${t.targetId}`),
    check("peer_complete", sql`(${t.submittedAt} IS NULL) = (${t.scores} IS NULL)`),
    uniqueIndex("peer_reviews_pair").on(t.roundId, t.authorId, t.targetId),
    index("peer_reviews_author").on(t.authorId),
    index("peer_reviews_target").on(t.targetId),
  ],
);

/** Platform-wide action journal (FR-08). Append-only by trigger. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    groupId: uuid("group_id"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("audit_group_time").on(t.groupId, t.createdAt)],
);
