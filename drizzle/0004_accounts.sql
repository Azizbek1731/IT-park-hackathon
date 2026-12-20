CREATE TABLE "auth_flows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purpose" text NOT NULL,
	"browser_hash" text NOT NULL,
	"start_hash" text NOT NULL,
	"lang" text NOT NULL,
	"signup" jsonb,
	"user_id" uuid,
	"phone" text,
	"telegram_id" bigint,
	"code_hash" text,
	"code_sent_at" timestamp with time zone,
	"codes_sent" integer DEFAULT 0 NOT NULL,
	"code_message_id" integer,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_flows_browser_hash_unique" UNIQUE("browser_hash"),
	CONSTRAINT "auth_flows_start_hash_unique" UNIQUE("start_hash")
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone" text NOT NULL,
	"password_hash" text,
	"role" text NOT NULL,
	"full_name" text NOT NULL,
	"specialty" text,
	"telegram_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_phone_unique" UNIQUE("phone"),
	CONSTRAINT "users_telegram_id_unique" UNIQUE("telegram_id")
);
--> statement-breakpoint
ALTER TABLE "patients" ALTER COLUMN "age" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ALTER COLUMN "region" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ALTER COLUMN "stroke_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ALTER COLUMN "condition" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ALTER COLUMN "caregiver_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ALTER COLUMN "caregiver_relation" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "doctor_id" uuid;--> statement-breakpoint
ALTER TABLE "auth_flows" ADD CONSTRAINT "auth_flows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_flows_telegram_idx" ON "auth_flows" USING btree ("telegram_id","created_at");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_doctor_id_users_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "patients_doctor_idx" ON "patients" USING btree ("doctor_id");--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_owner_id_unique" UNIQUE("owner_id");