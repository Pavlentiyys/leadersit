CREATE TYPE "public"."sprint_status" AS ENUM('planning', 'active', 'closed');--> statement-breakpoint
CREATE TABLE "sprints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"name" text NOT NULL,
	"goal" text DEFAULT '' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" "sprint_status" DEFAULT 'planning' NOT NULL,
	"scrum_master_id" text,
	"planning_notes" text DEFAULT '' NOT NULL,
	"review_notes" text DEFAULT '' NOT NULL,
	"retro_well" text DEFAULT '' NOT NULL,
	"retro_improve" text DEFAULT '' NOT NULL,
	"retro_actions" text DEFAULT '' NOT NULL,
	"committed" integer,
	"completed" integer,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	CONSTRAINT "sprints_dates" CHECK ("sprints"."ends_at" >= "sprints"."starts_at"),
	CONSTRAINT "sprints_closed" CHECK (("sprints"."status" = 'closed') = ("sprints"."closed_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "sprint_id" uuid;--> statement-breakpoint
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_scrum_master_id_user_id_fk" FOREIGN KEY ("scrum_master_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sprints_team_number" ON "sprints" USING btree ("team_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "sprints_one_open" ON "sprints" USING btree ("team_id") WHERE "sprints"."status" <> 'closed';--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_sprint_id_sprints_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "public"."sprints"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tasks_sprint" ON "tasks" USING btree ("sprint_id");