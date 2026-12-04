// ТЗ team stage: teams, membership & requests, Kanban tasks with event history, comments, chat, audit log.
import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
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

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    /** human id within the team: #1, #2… */
    number: integer("number").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: taskStatus("status").notNull().default("backlog"),
    assigneeId: text("assignee_id").references(() => user.id, { onDelete: "set null" }),
    deadline: ts("deadline"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tasks_team_number").on(t.teamId, t.number), index("tasks_team_status").on(t.teamId, t.status)],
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
    action: text("action").notNull(), // created | moved | edited | assigned | commented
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
