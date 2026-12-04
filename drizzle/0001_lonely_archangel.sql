CREATE TYPE "public"."attempt_kind" AS ENUM('graded', 'practice');--> statement-breakpoint
CREATE TYPE "public"."attempt_status" AS ENUM('in_progress', 'submitted', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('xp', 'coin');--> statement-breakpoint
CREATE TYPE "public"."rarity" AS ENUM('common', 'rare', 'epic');--> statement-breakpoint
CREATE TYPE "public"."skin_slot" AS ENUM('body', 'head', 'eyes', 'neck', 'back', 'tail');--> statement-breakpoint
CREATE TYPE "public"."skin_source" AS ENUM('default', 'shop', 'achievement');--> statement-breakpoint
CREATE TABLE "achievements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"rarity" "rarity" DEFAULT 'common' NOT NULL,
	"reward_skin_id" uuid,
	CONSTRAINT "achievements_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "attempt_theory" (
	"attempt_id" uuid PRIMARY KEY NOT NULL,
	"seen" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"first_try" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_module_schedule" (
	"group_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"opens_at" timestamp with time zone,
	"deadline_at" timestamp with time zone,
	CONSTRAINT "group_module_schedule_group_id_module_id_pk" PRIMARY KEY("group_id","module_id")
);
--> statement-breakpoint
CREATE TABLE "ledger" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"currency" "currency" NOT NULL,
	"amount" integer NOT NULL,
	"reason" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "module_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"module_id" uuid NOT NULL,
	"module_version_id" uuid NOT NULL,
	"kind" "attempt_kind" NOT NULL,
	"attempt_no" smallint,
	"status" "attempt_status" DEFAULT 'in_progress' NOT NULL,
	"seed" integer NOT NULL,
	"theory_score" smallint,
	"scenario_score" smallint,
	"quiz_score" smallint,
	"total_score" smallint,
	"counted" boolean,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	CONSTRAINT "graded_has_no" CHECK (("module_attempts"."kind" = 'graded') = ("module_attempts"."attempt_no" IS NOT NULL)),
	CONSTRAINT "attempt_no_range" CHECK ("module_attempts"."attempt_no" IS NULL OR "module_attempts"."attempt_no" BETWEEN 1 AND 3)
);
--> statement-breakpoint
CREATE TABLE "module_results" (
	"user_id" text NOT NULL,
	"module_id" uuid NOT NULL,
	"best_attempt_id" uuid,
	"best_score" smallint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "module_results_user_id_module_id_pk" PRIMARY KEY("user_id","module_id")
);
--> statement-breakpoint
CREATE TABLE "module_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"module_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"content" jsonb NOT NULL,
	"content_sha256" text NOT NULL,
	"published_by" text,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"order_idx" integer NOT NULL,
	"title" text NOT NULL,
	"current_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "modules_slug_unique" UNIQUE("slug"),
	CONSTRAINT "modules_order_idx_unique" UNIQUE("order_idx")
);
--> statement-breakpoint
CREATE TABLE "profile_stats" (
	"user_id" text PRIMARY KEY NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"coins" integer DEFAULT 0 NOT NULL,
	"xp_reached_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coins_non_negative" CHECK ("profile_stats"."coins" >= 0),
	CONSTRAINT "xp_non_negative" CHECK ("profile_stats"."xp" >= 0)
);
--> statement-breakpoint
CREATE TABLE "quiz_responses" (
	"attempt_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"answer" jsonb NOT NULL,
	"correct" boolean NOT NULL,
	CONSTRAINT "quiz_responses_attempt_id_question_id_pk" PRIMARY KEY("attempt_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "scenario_runs" (
	"attempt_id" uuid PRIMARY KEY NOT NULL,
	"state" jsonb NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "score_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"points" integer NOT NULL,
	"reason" text NOT NULL,
	"actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"slot" "skin_slot" NOT NULL,
	"rarity" "rarity" DEFAULT 'common' NOT NULL,
	"source" "skin_source" NOT NULL,
	"price_coins" integer,
	"model_key" text NOT NULL,
	CONSTRAINT "skins_code_unique" UNIQUE("code"),
	CONSTRAINT "shop_has_price" CHECK (("skins"."source" = 'shop') = ("skins"."price_coins" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "user_achievements" (
	"user_id" text NOT NULL,
	"achievement_id" uuid NOT NULL,
	"source_ref" text,
	"awarded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_achievements_user_id_achievement_id_pk" PRIMARY KEY("user_id","achievement_id")
);
--> statement-breakpoint
CREATE TABLE "user_cats" (
	"user_id" text PRIMARY KEY NOT NULL,
	"spec" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_equipped" (
	"user_id" text NOT NULL,
	"slot" "skin_slot" NOT NULL,
	"skin_id" uuid NOT NULL,
	CONSTRAINT "user_equipped_user_id_slot_pk" PRIMARY KEY("user_id","slot")
);
--> statement-breakpoint
CREATE TABLE "user_skins" (
	"user_id" text NOT NULL,
	"skin_id" uuid NOT NULL,
	"acquired_via" "skin_source" NOT NULL,
	"acquired_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_skins_user_id_skin_id_pk" PRIMARY KEY("user_id","skin_id")
);
--> statement-breakpoint
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_reward_skin_id_skins_id_fk" FOREIGN KEY ("reward_skin_id") REFERENCES "public"."skins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_theory" ADD CONSTRAINT "attempt_theory_attempt_id_module_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."module_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_module_schedule" ADD CONSTRAINT "group_module_schedule_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_module_schedule" ADD CONSTRAINT "group_module_schedule_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger" ADD CONSTRAINT "ledger_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_attempts" ADD CONSTRAINT "module_attempts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_attempts" ADD CONSTRAINT "module_attempts_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_attempts" ADD CONSTRAINT "module_attempts_module_version_id_module_versions_id_fk" FOREIGN KEY ("module_version_id") REFERENCES "public"."module_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_results" ADD CONSTRAINT "module_results_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_results" ADD CONSTRAINT "module_results_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_results" ADD CONSTRAINT "module_results_best_attempt_id_module_attempts_id_fk" FOREIGN KEY ("best_attempt_id") REFERENCES "public"."module_attempts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_versions" ADD CONSTRAINT "module_versions_module_id_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."modules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_versions" ADD CONSTRAINT "module_versions_published_by_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_stats" ADD CONSTRAINT "profile_stats_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_responses" ADD CONSTRAINT "quiz_responses_attempt_id_module_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."module_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenario_runs" ADD CONSTRAINT "scenario_runs_attempt_id_module_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."module_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_achievement_id_achievements_id_fk" FOREIGN KEY ("achievement_id") REFERENCES "public"."achievements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_cats" ADD CONSTRAINT "user_cats_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_equipped" ADD CONSTRAINT "user_equipped_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_equipped" ADD CONSTRAINT "user_equipped_skin_id_skins_id_fk" FOREIGN KEY ("skin_id") REFERENCES "public"."skins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_skins" ADD CONSTRAINT "user_skins_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_skins" ADD CONSTRAINT "user_skins_skin_id_skins_id_fk" FOREIGN KEY ("skin_id") REFERENCES "public"."skins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ledger_user" ON "ledger" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attempts_graded_no" ON "module_attempts" USING btree ("user_id","module_id","attempt_no") WHERE "module_attempts"."kind" = 'graded';--> statement-breakpoint
CREATE UNIQUE INDEX "attempts_one_in_progress" ON "module_attempts" USING btree ("user_id","module_id") WHERE "module_attempts"."status" = 'in_progress';--> statement-breakpoint
CREATE INDEX "attempts_user_module" ON "module_attempts" USING btree ("user_id","module_id");--> statement-breakpoint
CREATE UNIQUE INDEX "module_versions_module_no" ON "module_versions" USING btree ("module_id","version_no");--> statement-breakpoint
CREATE INDEX "profile_stats_xp" ON "profile_stats" USING btree ("xp");--> statement-breakpoint
CREATE INDEX "score_events_user" ON "score_events" USING btree ("user_id");