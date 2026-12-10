CREATE TYPE "public"."peer_scope" AS ENUM('team', 'group');--> statement-breakpoint
CREATE TABLE "attachment_blobs" (
	"attachment_id" uuid PRIMARY KEY NOT NULL,
	"data" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"task_id" uuid,
	"message_id" uuid,
	"uploader_id" text,
	"file_name" text NOT NULL,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attachments_one_owner" CHECK (("attachments"."task_id" IS NULL) <> ("attachments"."message_id" IS NULL)),
	CONSTRAINT "attachments_size" CHECK ("attachments"."size" > 0)
);
--> statement-breakpoint
CREATE TABLE "peer_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"target_id" text NOT NULL,
	"scores" jsonb,
	"comment" text,
	"submitted_at" timestamp with time zone,
	CONSTRAINT "peer_not_self" CHECK ("peer_reviews"."author_id" <> "peer_reviews"."target_id"),
	CONSTRAINT "peer_complete" CHECK (("peer_reviews"."submitted_at" IS NULL) = ("peer_reviews"."scores" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "peer_rounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"title" text NOT NULL,
	"scope" "peer_scope" NOT NULL,
	"per_student" smallint DEFAULT 2 NOT NULL,
	"anonymous" boolean DEFAULT true NOT NULL,
	"bonus_points" smallint DEFAULT 0 NOT NULL,
	"deadline_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "peer_bonus_range" CHECK ("peer_rounds"."bonus_points" BETWEEN 0 AND 10),
	CONSTRAINT "peer_per_student_range" CHECK ("peer_rounds"."per_student" BETWEEN 1 AND 5)
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "locked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "locked_by" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "lock_reason" text;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "locked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "locked_by" text;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "lock_reason" text;--> statement-breakpoint
ALTER TABLE "attachment_blobs" ADD CONSTRAINT "attachment_blobs_attachment_id_attachments_id_fk" FOREIGN KEY ("attachment_id") REFERENCES "public"."attachments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploader_id_user_id_fk" FOREIGN KEY ("uploader_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_reviews" ADD CONSTRAINT "peer_reviews_round_id_peer_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."peer_rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_reviews" ADD CONSTRAINT "peer_reviews_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_reviews" ADD CONSTRAINT "peer_reviews_target_id_user_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_rounds" ADD CONSTRAINT "peer_rounds_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_rounds" ADD CONSTRAINT "peer_rounds_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attachments_team" ON "attachments" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "attachments_task" ON "attachments" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "attachments_message" ON "attachments" USING btree ("message_id");--> statement-breakpoint
CREATE UNIQUE INDEX "peer_reviews_pair" ON "peer_reviews" USING btree ("round_id","author_id","target_id");--> statement-breakpoint
CREATE INDEX "peer_reviews_author" ON "peer_reviews" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "peer_reviews_target" ON "peer_reviews" USING btree ("target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "peer_rounds_one_open" ON "peer_rounds" USING btree ("group_id") WHERE "peer_rounds"."closed_at" IS NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_locked_by_user_id_fk" FOREIGN KEY ("locked_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_locked_by_user_id_fk" FOREIGN KEY ("locked_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;