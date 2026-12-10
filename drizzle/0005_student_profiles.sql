CREATE TABLE "student_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"about" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_profiles_skills_max" CHECK (coalesce(cardinality("student_profiles"."skills"), 0) <= 8),
	CONSTRAINT "student_profiles_about_max" CHECK (char_length("student_profiles"."about") <= 280)
);
--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;