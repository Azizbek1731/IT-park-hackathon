CREATE TABLE "body_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"patient_id" text NOT NULL,
	"part" text NOT NULL,
	"duration_sec" integer NOT NULL,
	"score" integer NOT NULL,
	"symmetry" integer,
	"easy_mode" boolean DEFAULT false NOT NULL,
	"results" jsonb NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "body_session_id" uuid;--> statement-breakpoint
ALTER TABLE "body_sessions" ADD CONSTRAINT "body_sessions_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "body_sessions_patient_created_idx" ON "body_sessions" USING btree ("patient_id","created_at");--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_body_session_id_body_sessions_id_fk" FOREIGN KEY ("body_session_id") REFERENCES "public"."body_sessions"("id") ON DELETE cascade ON UPDATE no action;