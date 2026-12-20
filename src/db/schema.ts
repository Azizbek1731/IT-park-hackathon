import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * patient: the patient, or the relative who looks after them, signed up themselves.
 * doctor: added by the admin; sees only the patients who chose them.
 * admin: adds doctors (a phone number in ADMIN_PHONES makes an admin).
 */
export type UserRole = "patient" | "doctor" | "admin";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** "+998901234567", the sign-in name. Confirmed in Telegram; a new doctor's is typed by the admin first. */
  phone: text("phone").notNull().unique(),
  /** Null: signs in with a Telegram code only (a doctor who has not set a password, the demo accounts). */
  passwordHash: text("password_hash"),
  role: text("role").$type<UserRole>().notNull(),
  fullName: text("full_name").notNull(),
  /** Doctors only: neurologist, speech therapist, … */
  specialty: text("specialty"),
  /** The Telegram account that shared this number; codes go there. Null until a new doctor opens the bot. */
  telegramId: bigint("telegram_id", { mode: "number" }).unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Signed-in browsers. The cookie holds a random token; only its SHA-256 is stored. */
export const authSessions = pgTable(
  "auth_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
);

/** signup: creates the account. login: signs in without a password. reset: sets a new password. */
export type AuthPurpose = "signup" | "login" | "reset";

/** What was typed on /royxat, kept until the code from Telegram confirms the phone number. */
export type SignupDetails = {
  fullName: string;
  passwordHash: string;
  patient: { fullName: string; age: number | null; caregiverName: string | null; caregiverRelation: string | null };
};

/**
 * One "code from Telegram" in progress: begun in a browser, continued in the bot, finished in the
 * same browser with the code. The account itself is only created at the end, so `users` never
 * holds an unconfirmed number. Tokens and codes are stored as hashes; rows die after 30 minutes.
 */
export const authFlows = pgTable(
  "auth_flows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    purpose: text("purpose").$type<AuthPurpose>().notNull(),
    /** The cookie that ties the flow to the browser that began it. */
    browserHash: text("browser_hash").notNull().unique(),
    /** The ?start= value of the link that opens the bot. */
    startHash: text("start_hash").notNull().unique(),
    /** Language of the bot's messages. */
    lang: text("lang").notNull(),
    signup: jsonb("signup").$type<SignupDetails>(),
    /** login, reset: the account, once known. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** signup: the number shared in Telegram. login, reset: the number typed on the site. */
    phone: text("phone"),
    telegramId: bigint("telegram_id", { mode: "number" }),
    codeHash: text("code_hash"),
    codeSentAt: timestamp("code_sent_at", { withTimezone: true }),
    codesSent: integer("codes_sent").notNull().default(0),
    /** The bot's message with the code, marked as used at the end. */
    codeMessageId: integer("code_message_id"),
    /** Wrong codes typed on the site. */
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_flows_telegram_idx").on(t.telegramId, t.createdAt)],
);

export const patients = pgTable(
  "patients",
  {
    id: text("id").primaryKey(),
    fullName: text("full_name").notNull(),
    // Optional at sign-up; the family can leave them out.
    age: integer("age"),
    region: text("region"),
    strokeDate: date("stroke_date"),
    condition: text("condition"),
    caregiverName: text("caregiver_name"),
    caregiverRelation: text("caregiver_relation"),
    /** The account that signed this patient up. Deleting the account deletes the patient's data. */
    ownerId: uuid("owner_id")
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The doctor the patient chose to share their results with; none by default. */
    doctorId: uuid("doctor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("patients_doctor_idx").on(t.doctorId)],
);

/** naming: picture → say the word. repeat: listen → repeat the phrase. */
export type ExerciseKind = "naming" | "repeat";

export const exercises = pgTable("exercises", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<ExerciseKind>().notNull(),
  target: text("target").notNull(),
  emoji: text("emoji").notNull(),
  hint: text("hint").notNull(),
  difficulty: integer("difficulty").notNull(),
  sortOrder: integer("sort_order").notNull(),
});

/**
 * The home-practice list a speech therapist or neurologist prescribes for one
 * patient. Without a plan the patient gets the default daily set.
 */
export const therapyPlans = pgTable("therapy_plans", {
  patientId: text("patient_id")
    .primaryKey()
    .references(() => patients.id, { onDelete: "cascade" }),
  exerciseIds: jsonb("exercise_ids").$type<string[]>().notNull(),
  prescribedBy: text("prescribed_by").notNull(),
  note: text("note"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Verdict = "correct" | "partial" | "missed";

export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id")
      .notNull()
      .references(() => exercises.id),
    transcript: text("transcript"),
    score: integer("score"),
    aiVerdict: text("ai_verdict").$type<Verdict>(),
    familyVerdict: text("family_verdict").$type<Verdict>(),
    sttProvider: text("stt_provider"),
    /** Seeded sample history for the demo, never real patient data. */
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attempts_patient_created_idx").on(t.patientId, t.createdAt)],
);

/** Morning or evening facial-exercise session; the prescription is twice a day. */
export type FaceSlot = "ertalab" | "kechqurun";

/** Per-exercise outcome of one facial session, measured on-device with MediaPipe. */
export type FaceExerciseResult = {
  exerciseId: string;
  repsDone: number;
  repsTarget: number;
  /** Highest activation reached, 0–100, relative to the patient's neutral face. */
  peak: number;
  /** Mean activation of the patient's left / right side during holds, 0–100. */
  left: number | null;
  right: number | null;
  /** min(left, right) / max(left, right) during holds, 0–100. */
  symmetry: number | null;
  score: number;
};

export const faceSessions = pgTable(
  "face_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    slot: text("slot").$type<FaceSlot>().notNull(),
    durationSec: integer("duration_sec").notNull(),
    score: integer("score").notNull(),
    symmetry: integer("symmetry"),
    easyMode: boolean("easy_mode").notNull().default(false),
    results: jsonb("results").$type<FaceExerciseResult[]>().notNull(),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("face_sessions_patient_created_idx").on(t.patientId, t.createdAt)],
);

/** Part of the body one session trains; each part needs its own distance from the camera. */
export type BodyPart = "arm" | "hand" | "leg";

/** One side of the body in one exercise, measured on-device with MediaPipe. */
export type BodySideResult = {
  reps: number;
  /** Widest range the patient held, in the exercise's unit: degrees, or % of full hand movement. */
  range: number;
};

export type BodyExerciseResult = {
  exerciseId: string;
  repsTarget: number;
  left: BodySideResult;
  right: BodySideResult;
  /** weaker side / stronger side, 0–100; null when neither side moved. */
  symmetry: number | null;
  score: number;
};

export const bodySessions = pgTable(
  "body_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    part: text("part").$type<BodyPart>().notNull(),
    durationSec: integer("duration_sec").notNull(),
    score: integer("score").notNull(),
    symmetry: integer("symmetry"),
    easyMode: boolean("easy_mode").notNull().default(false),
    results: jsonb("results").$type<BodyExerciseResult[]>().notNull(),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("body_sessions_patient_created_idx").on(t.patientId, t.createdAt)],
);

export type ReportKind = "face_session" | "body_session";

/** Reports delivered to the doctor's inbox (and to Telegram when configured). */
export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    kind: text("kind").$type<ReportKind>().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    /** "ai" when GPT wrote the narrative, "rules" for the template fallback. */
    author: text("author").notNull(),
    faceSessionId: uuid("face_session_id").references(() => faceSessions.id, { onDelete: "cascade" }),
    bodySessionId: uuid("body_session_id").references(() => bodySessions.id, { onDelete: "cascade" }),
    deliveredVia: text("delivered_via"),
    readAt: timestamp("read_at", { withTimezone: true }),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reports_patient_created_idx").on(t.patientId, t.createdAt)],
);

export type FaceSession = typeof faceSessions.$inferSelect;
export type BodySession = typeof bodySessions.$inferSelect;
export type Report = typeof reports.$inferSelect;
export type Patient = typeof patients.$inferSelect;
export type Exercise = typeof exercises.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
export type User = typeof users.$inferSelect;
export type AuthFlow = typeof authFlows.$inferSelect;
