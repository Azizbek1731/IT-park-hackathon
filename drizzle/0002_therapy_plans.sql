CREATE TABLE "therapy_plans" (
	"patient_id" text PRIMARY KEY NOT NULL,
	"exercise_ids" jsonb NOT NULL,
	"prescribed_by" text NOT NULL,
	"note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "therapy_plans" ADD CONSTRAINT "therapy_plans_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;