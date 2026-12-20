import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { faceSessions, reports } from "@/db/schema";
import { DEMO_PATIENT_ID } from "@/db/seed";
import { getRequestI18n } from "@/i18n/request";
import { writeSessionTexts } from "@/lib/ai/session-texts";
import { apiAccount } from "@/lib/auth/access";
import { signText } from "@/lib/ai/sign";
import { FACE_EXERCISES, faceSlotFor } from "@/lib/face/exercises";
import { getFaceOverview } from "@/lib/face/queries";
import {
  faceReportInstructions,
  reportTitle,
  ruleBasedDoctorReport,
  ruleBasedPatientFeedback,
} from "@/lib/face/report";
import { summarize } from "@/lib/face/scoring";
import { getPatient } from "@/lib/queries";
import { sendTelegram } from "@/lib/notify/telegram";

const pct = z.number().int().min(0).max(100);

const Session = z.object({
  durationSec: z.number().int().min(10).max(3600),
  easyMode: z.boolean(),
  results: z
    .array(
      z.object({
        exerciseId: z.string().refine((id) => FACE_EXERCISES.some((e) => e.id === id)),
        repsDone: z.number().int().min(0).max(20),
        repsTarget: z.number().int().min(1).max(20),
        peak: pct,
        left: pct.nullable(),
        right: pct.nullable(),
        symmetry: pct.nullable(),
        score: pct,
      }),
    )
    .min(1)
    .max(FACE_EXERCISES.length),
});

/**
 * Saves one facial-exercise session, writes the doctor report (GPT, or the
 * template when GPT is unavailable), files it in the doctor inbox, forwards it
 * to Telegram when configured, and returns spoken feedback for the patient.
 */
export async function POST(request: Request) {
  const account = await apiAccount(["patient"]);
  if (account instanceof Response) return account;
  const patientId = account.patientId!;
  const { lang, t } = await getRequestI18n();
  const parsed = Session.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: t("Notoʻgʻri maʼlumot.") }, { status: 400 });
  }
  const { durationSec, easyMode, results } = parsed.data;
  const { score, symmetry } = summarize(results);
  const now = new Date();
  const slot = faceSlotFor(now);

  const db = await getDb();
  const [session] = await db
    .insert(faceSessions)
    .values({ patientId, slot, durationSec, score, symmetry, easyMode, results })
    .returning();

  const [patient, overview] = await Promise.all([getPatient(patientId), getFaceOverview(patientId)]);
  const patientName = t((patient?.fullName ?? "Bemor").replace(" (namuna bemor)", ""));
  const input = {
    patientName,
    slot,
    durationSec,
    score,
    symmetry,
    results,
    sessionsToday: overview.today.length,
    createdAt: now,
    previousSymmetry: overview.symmetryPrev7,
  };

  const ai = await writeSessionTexts(faceReportInstructions(lang), {
    sample: false,
    patient: patientName,
    slot,
    minutes: Math.round(durationSec / 60),
    easyMode,
    overallScore: score,
    symmetryPercent: symmetry,
    previous7DaysSymmetryPercent: overview.symmetryPrev7,
    sessionsToday: overview.today.length,
    sessionsPerDayPrescribed: 2,
    exercises: results.map((r) => ({
      name: t(FACE_EXERCISES.find((e) => e.id === r.exerciseId)?.title ?? r.exerciseId),
      reps: `${r.repsDone}/${r.repsTarget}`,
      score: r.score,
      symmetryPercent: r.symmetry,
      patientLeftSide: r.left,
      patientRightSide: r.right,
    })),
  });

  const title = reportTitle({ slot, createdAt: now }, lang);
  const body = ai?.doctor ?? ruleBasedDoctorReport(input, lang);
  const feedback = ai?.patient ?? ruleBasedPatientFeedback(score, lang);

  const [report] = await db
    .insert(reports)
    .values({
      patientId,
      kind: "face_session",
      title,
      body,
      author: ai ? "ai" : "rules",
      faceSessionId: session.id,
    })
    .returning();

  // The one Telegram chat is the demo's; real patients' reports stay in their doctor's inbox.
  const delivered = patientId === DEMO_PATIENT_ID && (await sendTelegram(`🩺 ${title}\n\n${body}`));
  if (delivered) {
    await db.update(reports).set({ deliveredVia: "telegram" }).where(eq(reports.id, report.id));
  }

  return Response.json({
    sessionId: session.id,
    score,
    symmetry,
    sessionsToday: overview.today.length,
    feedback: { text: feedback, token: signText(feedback) },
    report: { title, body, author: report.author, deliveredVia: delivered ? "telegram" : "inbox" },
  });
}
