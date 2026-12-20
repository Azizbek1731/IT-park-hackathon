import { and, eq, max, sql } from "drizzle-orm";
import type { Db } from "./index";
import {
  attempts,
  bodySessions,
  exercises,
  faceSessions,
  patients,
  reports,
  type BodyPart,
  type FaceExerciseResult,
  type FaceSlot,
  type Verdict,
} from "./schema";
import { exercisesFor } from "@/lib/body/exercises";
import { bodyReportTitle, ruleBasedBodyReport } from "@/lib/body/report";
import { scoreExercise, summarizeBody } from "@/lib/body/scoring";
import { DEMO_PATIENT_ID, EXERCISES } from "@/lib/demo";
import { FACE_EXERCISES } from "@/lib/face/exercises";
import { reportTitle, ruleBasedDoctorReport } from "@/lib/face/report";
import { summarize } from "@/lib/face/scoring";
import { verdictFromScore } from "@/lib/scoring";

export { DEMO_PATIENT_ID, EXERCISES };

const DEMO_PATIENT = {
  id: DEMO_PATIENT_ID,
  fullName: "Karim aka (namuna bemor)",
  age: 64,
  region: "Urganch shahri, Xorazm",
  strokeDate: "2026-09-14",
  condition: "Ishemik insultdan keyingi motor afaziya",
  caregiverName: "Dilnoza",
  caregiverRelation: "qizi",
};

/** Small deterministic PRNG so the sample history is identical on every machine. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic UUID-shaped id, so re-running the seed never duplicates rows. */
function sampleId(n: number) {
  const hex = n.toString(16).padStart(12, "0");
  return `00000000-0000-4000-8000-${hex}`;
}

const SAMPLE_DAYS = 12;

function buildSampleAttempts(now: Date) {
  const rand = mulberry32(2026);
  const rows: (typeof attempts.$inferInsert)[] = [];
  let n = 0;
  for (let day = SAMPLE_DAYS; day >= 1; day--) {
    // Two missed days, so adherence in the demo is realistic rather than perfect.
    if (day === 9 || day === 4) continue;
    const progress = (SAMPLE_DAYS - day) / SAMPLE_DAYS;
    const perDay = 4 + Math.floor(rand() * 4);
    for (let i = 0; i < perDay; i++) {
      const exercise = EXERCISES[Math.floor(rand() * EXERCISES.length)];
      const base = 40 + progress * 46 - exercise.difficulty * 3;
      const score = Math.max(5, Math.min(100, Math.round(base + (rand() - 0.5) * 30)));
      const aiVerdict = verdictFromScore(score);
      // The family reviews most attempts and sometimes disagrees with the AI,
      // as they would with real speech recognition on impaired speech.
      const reviewRoll = rand();
      const familyVerdict: Verdict | null =
        reviewRoll < 0.55 ? aiVerdict : reviewRoll < 0.68 ? (aiVerdict === "missed" ? "partial" : "missed") : null;
      const createdAt = new Date(now);
      createdAt.setUTCDate(createdAt.getUTCDate() - day);
      createdAt.setUTCHours(4 + Math.floor(rand() * 10), Math.floor(rand() * 60), 0, 0);
      rows.push({
        id: sampleId(++n),
        patientId: DEMO_PATIENT_ID,
        exerciseId: exercise.id,
        transcript: null,
        score,
        aiVerdict,
        familyVerdict,
        sttProvider: "sample",
        isSample: true,
        createdAt,
      });
    }
  }
  return rows;
}

/** Twelve days of morning/evening facial sessions with slowly improving symmetry. */
function buildSampleFaceSessions(now: Date) {
  const rand = mulberry32(1986);
  const sessions: (typeof faceSessions.$inferInsert)[] = [];
  let n = 0;
  for (let day = SAMPLE_DAYS; day >= 1; day--) {
    if (day === 7) continue; // one missed day
    const progress = (SAMPLE_DAYS - day) / SAMPLE_DAYS;
    const slots: FaceSlot[] = day % 4 === 0 ? ["ertalab"] : ["ertalab", "kechqurun"];
    for (const slot of slots) {
      const results: FaceExerciseResult[] = FACE_EXERCISES.map((ex) => {
        const strong = 30 + progress * 22 + (rand() - 0.5) * 12;
        const symmetry = Math.min(98, Math.round(55 + progress * 24 + (rand() - 0.5) * 14));
        const sided = Boolean(ex.left);
        // The patient's left side is the weaker one in this sample.
        const right = sided ? Math.round(strong) : null;
        const left = sided ? Math.round(strong * (symmetry / 100)) : null;
        const repRoll = rand();
        const repsDone = repRoll < 0.1 + (1 - progress) * 0.15 ? 1 : repRoll < 0.3 + (1 - progress) * 0.3 ? 2 : 3;
        const peak = Math.round(Math.min(95, strong + rand() * 10));
        const sym = sided ? symmetry : null;
        const score = Math.round(
          100 * (0.5 * (repsDone / 3) + 0.3 * Math.min(1, peak / 100 / Math.min(1, ex.threshold * 1.6)) + 0.2 * (sym !== null ? sym / 100 : repsDone / 3)),
        );
        return { exerciseId: ex.id, repsDone, repsTarget: ex.reps, peak, left, right, symmetry: sym, score };
      });
      const { score, symmetry } = summarize(results);
      const createdAt = new Date(now);
      createdAt.setUTCDate(createdAt.getUTCDate() - day);
      createdAt.setUTCHours(slot === "ertalab" ? 3 + Math.floor(rand() * 3) : 12 + Math.floor(rand() * 4), Math.floor(rand() * 60), 0, 0);
      sessions.push({
        id: sampleId(10_000 + ++n),
        patientId: DEMO_PATIENT_ID,
        slot,
        durationSec: 220 + Math.floor(rand() * 100),
        score,
        symmetry,
        results,
        isSample: true,
        createdAt,
      });
    }
  }
  return sessions;
}

/** Twelve days of arm, hand and leg sessions: the left side starts weak and slowly gains range. */
function buildSampleBodySessions(now: Date) {
  const rand = mulberry32(1731);
  const sessions: (typeof bodySessions.$inferInsert & { id: string; createdAt: Date; symmetry: number | null })[] = [];
  let n = 0;
  for (let day = SAMPLE_DAYS; day >= 1; day--) {
    if (day === 10 || day === 5) continue; // two missed days
    const progress = (SAMPLE_DAYS - day) / SAMPLE_DAYS;
    const parts: BodyPart[] = day % 3 === 0 ? ["arm", "leg"] : day % 3 === 1 ? ["arm", "hand"] : ["hand", "leg"];
    parts.forEach((part, i) => {
      const results = exercisesFor(part).map((ex) => {
        const side = (share: number) => {
          const range = Math.round(ex.full * Math.min(1, share + (rand() - 0.5) * 0.08));
          return { range, reps: range >= ex.target ? ex.reps : range >= ex.target * 0.8 ? 1 + Math.floor(rand() * 2) : Math.floor(rand() * 2) };
        };
        return scoreExercise(ex, side(0.46 + progress * 0.28), side(0.9));
      });
      const createdAt = new Date(now);
      createdAt.setUTCDate(createdAt.getUTCDate() - day);
      createdAt.setUTCHours(5 + i * 6, Math.floor(rand() * 60), 0, 0);
      sessions.push({
        id: sampleId(30_000 + ++n),
        patientId: DEMO_PATIENT_ID,
        part,
        durationSec: 110 + Math.floor(rand() * 60),
        ...summarizeBody(results),
        results,
        isSample: true,
        createdAt,
      });
    });
  }
  return sessions;
}

export async function seedIfEmpty(db: Db) {
  await db.insert(patients).values(DEMO_PATIENT).onConflictDoNothing();
  await db.insert(exercises).values(EXERCISES).onConflictDoNothing();

  const existing = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(eq(attempts.patientId, DEMO_PATIENT_ID))
    .limit(1);
  if (existing.length === 0) {
    await db.insert(attempts).values(buildSampleAttempts(new Date())).onConflictDoNothing();
  }

  // Only sample sessions count here, so real sessions never block re-seeding the samples.
  const existingFace = await db
    .select({ id: faceSessions.id })
    .from(faceSessions)
    .where(and(eq(faceSessions.patientId, DEMO_PATIENT_ID), eq(faceSessions.isSample, true)))
    .limit(1);
  if (existingFace.length === 0) {
    const sessions = buildSampleFaceSessions(new Date());
    await db.insert(faceSessions).values(sessions).onConflictDoNothing();
    // Reports for the three most recent sample sessions, so the doctor inbox is not empty.
    const recent = sessions.slice(-3);
    await db
      .insert(reports)
      .values(
        recent.map((s, i) => {
          const sameDay = sessions.filter((x) => x.createdAt!.toDateString() === s.createdAt!.toDateString());
          return {
            id: sampleId(20_000 + i),
            patientId: DEMO_PATIENT_ID,
            kind: "face_session" as const,
            title: reportTitle({ slot: s.slot, createdAt: s.createdAt! }),
            body: `Namuna maʼlumot. ${ruleBasedDoctorReport({
              patientName: DEMO_PATIENT.fullName.replace(" (namuna bemor)", ""),
              slot: s.slot,
              durationSec: s.durationSec,
              score: s.score,
              symmetry: s.symmetry ?? null,
              results: s.results,
              sessionsToday: sameDay.indexOf(s) + 1,
              createdAt: s.createdAt!,
              previousSymmetry: null,
            })}`,
            author: "rules",
            faceSessionId: s.id,
            isSample: true,
            readAt: i < 2 ? s.createdAt : null,
            createdAt: s.createdAt,
          };
        }),
      )
      .onConflictDoNothing();
  }
  const existingBody = await db
    .select({ id: bodySessions.id })
    .from(bodySessions)
    .where(and(eq(bodySessions.patientId, DEMO_PATIENT_ID), eq(bodySessions.isSample, true)))
    .limit(1);
  if (existingBody.length === 0) {
    const sessions = buildSampleBodySessions(new Date());
    await db.insert(bodySessions).values(sessions).onConflictDoNothing();
    // The latest sample session also sits in the doctor inbox, already read.
    const last = sessions[sessions.length - 1];
    const patientName = DEMO_PATIENT.fullName.replace(" (namuna bemor)", "");
    await db
      .insert(reports)
      .values({
        id: sampleId(40_000),
        patientId: DEMO_PATIENT_ID,
        kind: "body_session",
        title: bodyReportTitle(last),
        body: `Namuna maʼlumot. ${ruleBasedBodyReport({ ...last, patientName })}`,
        author: "rules",
        bodySessionId: last.id,
        isSample: true,
        readAt: last.createdAt,
        createdAt: last.createdAt,
      })
      .onConflictDoNothing();
  }
}

/** Calendar days are counted in Uzbekistan time (UTC+5 all year), like on the dashboards. */
const TASHKENT_MS = 5 * 3600_000;
const localDay = (date: Date) => Math.floor((date.getTime() + TASHKENT_MS) / 86_400_000);

/**
 * Keeps the sample history ending yesterday, however long ago it was seeded:
 * otherwise a demo a few days later opens with "no practice for 3 days", and a
 * week later with empty charts. The samples are deterministic, so building them
 * for today gives the same rows with new dates, and only the dates are written.
 * They are absolute, so two servers may do this at once. Real data is not touched.
 */
export async function refreshSampleDates(db: Db, now = new Date()) {
  const isOld = async (table: typeof attempts | typeof faceSessions | typeof bodySessions) => {
    const [{ newest }] = await db
      .select({ newest: max(table.createdAt) })
      .from(table)
      .where(and(eq(table.patientId, DEMO_PATIENT_ID), eq(table.isSample, true)));
    return newest !== null && localDay(newest) < localDay(now) - 1;
  };
  const today = new Date(now.getTime() + TASHKENT_MS); // its UTC date is today's date in Tashkent
  const onlyTheDate = { createdAt: sql`excluded.created_at` };

  if (await isOld(attempts)) {
    await db.insert(attempts).values(buildSampleAttempts(today)).onConflictDoUpdate({ target: attempts.id, set: onlyTheDate });
  }
  if (await isOld(faceSessions)) {
    await db.insert(faceSessions).values(buildSampleFaceSessions(today)).onConflictDoUpdate({ target: faceSessions.id, set: onlyTheDate });
  }
  if (await isOld(bodySessions)) {
    await db.insert(bodySessions).values(buildSampleBodySessions(today)).onConflictDoUpdate({ target: bodySessions.id, set: onlyTheDate });
  }

  // A report is dated like its session, and its stored title names that date.
  const sampleReports = await db
    .select({
      id: reports.id,
      createdAt: reports.createdAt,
      readAt: reports.readAt,
      face: { slot: faceSessions.slot, createdAt: faceSessions.createdAt },
      body: { part: bodySessions.part, createdAt: bodySessions.createdAt },
    })
    .from(reports)
    .leftJoin(faceSessions, eq(faceSessions.id, reports.faceSessionId))
    .leftJoin(bodySessions, eq(bodySessions.id, reports.bodySessionId))
    .where(and(eq(reports.patientId, DEMO_PATIENT_ID), eq(reports.isSample, true)));
  for (const { id, createdAt, readAt, face, body } of sampleReports) {
    const title = face ? reportTitle(face) : body ? bodyReportTitle(body) : null;
    const date = face?.createdAt ?? body?.createdAt;
    if (!title || !date || date.getTime() === createdAt.getTime()) continue;
    await db.update(reports).set({ title, createdAt: date, readAt: readAt && date }).where(eq(reports.id, id));
  }
}
