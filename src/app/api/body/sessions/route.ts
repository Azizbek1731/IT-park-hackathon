import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bodySessions, reports } from "@/db/schema";
import { DEMO_PATIENT_ID } from "@/db/seed";
import { getRequestI18n } from "@/i18n/request";
import { writeSessionTexts } from "@/lib/ai/session-texts";
import { apiAccount } from "@/lib/auth/access";
import { signText } from "@/lib/ai/sign";
import { BODY_EXERCISES, bodyPart } from "@/lib/body/exercises";
import { getBodyOverview } from "@/lib/body/queries";
import { bodyReportInstructions, bodyReportTitle, ruleBasedBodyFeedback, ruleBasedBodyReport } from "@/lib/body/report";
import { scoreExercise, summarizeBody } from "@/lib/body/scoring";
import { sendTelegram } from "@/lib/notify/telegram";
import { getPatient } from "@/lib/queries";

const Side = z.object({ reps: z.number().int().min(0).max(20), range: z.number().int().min(0).max(220) });

const Session = z
  .object({
    part: z.enum(["arm", "hand", "leg"]),
    durationSec: z.number().int().min(5).max(3600),
    easyMode: z.boolean(),
    results: z.array(z.object({ exerciseId: z.string(), left: Side, right: Side })).min(1).max(6),
  })
  .refine((s) => s.results.every((r) => BODY_EXERCISES.some((e) => e.id === r.exerciseId && e.part === s.part)));

/**
 * Saves one arm, hand or leg session, writes the doctor report (GPT, or the
 * template when GPT is unavailable), files it in the doctor inbox, forwards it
 * to Telegram when configured, and returns spoken feedback for the patient.
 */
export async function POST(request: Request) {
  const account = await apiAccount(["patient"]);
  if (account instanceof Response) return account;
  const patientId = account.patientId!;
  const { lang, t } = await getRequestI18n();
  const parsed = Session.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: t("Notoʻgʻri maʼlumot.") }, { status: 400 });

  const { part, durationSec, easyMode } = parsed.data;
  const exercise = (id: string) => BODY_EXERCISES.find((e) => e.id === id)!;
  // Scored here from the measured ranges, not taken from the browser.
  const results = parsed.data.results.map((r) => scoreExercise(exercise(r.exerciseId), r.left, r.right));
  const { score, symmetry } = summarizeBody(results);
  const createdAt = new Date();

  const [patient, earlier] = await Promise.all([getPatient(patientId), getBodyOverview(patientId)]);
  const patientName = t((patient?.fullName ?? "Bemor").replace(" (namuna bemor)", ""));
  const db = await getDb();
  const [session] = await db
    .insert(bodySessions)
    .values({ patientId, part, durationSec, score, symmetry, easyMode, results, createdAt })
    .returning();

  const ai = await writeSessionTexts(bodyReportInstructions(lang), {
    patient: patientName,
    bodyPart: t(bodyPart(part).title),
    minutes: Math.max(1, Math.round(durationSec / 60)),
    easyMode,
    overallScore: score,
    weakerSideAsPercentOfStrongerSide: symmetry,
    exercises: results.map((r) => {
      const ex = exercise(r.exerciseId);
      const last7Days = earlier.perExercise.find((e) => e.id === ex.id);
      const side = (s: "left" | "right") => ({
        range: `${r[s].range}${ex.unit}`,
        averageOfLast7Days: last7Days && last7Days[s].range !== null ? `${last7Days[s].range}${ex.unit}` : null,
        repetitions: `${r[s].reps}/${r.repsTarget}`,
      });
      return { name: t(ex.title), healthyRange: `${ex.full}${ex.unit}`, score: r.score, patientLeftSide: side("left"), patientRightSide: side("right") };
    }),
  });

  const title = bodyReportTitle({ part, createdAt }, lang);
  const body = ai?.doctor ?? ruleBasedBodyReport({ patientName, part, durationSec, score, symmetry, results, createdAt }, lang);
  const feedback = ai?.patient ?? ruleBasedBodyFeedback(score, lang);
  const [report] = await db
    .insert(reports)
    .values({ patientId, kind: "body_session", title, body, author: ai ? "ai" : "rules", bodySessionId: session.id })
    .returning();

  // The one Telegram chat is the demo's; real patients' reports stay in their doctor's inbox.
  const delivered = patientId === DEMO_PATIENT_ID && (await sendTelegram(`🩺 ${title}\n\n${body}`));
  if (delivered) await db.update(reports).set({ deliveredVia: "telegram" }).where(eq(reports.id, report.id));

  return Response.json({
    score,
    symmetry,
    results,
    feedback: { text: feedback, token: signText(feedback) },
    report: { title, body, author: report.author, deliveredVia: delivered ? "telegram" : "inbox" },
  });
}
