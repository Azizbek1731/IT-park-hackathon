import { z } from "zod";
import { getRequestI18n } from "@/i18n/request";
import { generateText, isOpenAIConfigured } from "@/lib/ai/openai";
import { summaryInstructions } from "@/lib/ai/companion";
import { signText } from "@/lib/ai/sign";
import { accessiblePatientId, apiAccount } from "@/lib/auth/access";
import { getPatientOverview } from "@/lib/overview";

/** The family asks about their own patient; a doctor names the patient (one who chose them). */
const Summary = z.object({ audience: z.enum(["family", "doctor"]), patientId: z.string().min(1).max(80).optional() });

/** GPT writes a short note from the real numbers; the client voices it (Gemini TTS or Navoiy). */
export async function POST(request: Request) {
  const account = await apiAccount(["patient", "doctor"]);
  if (account instanceof Response) return account;
  const { lang, t } = await getRequestI18n();
  const parsed = Summary.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  }
  const patientId = await accessiblePatientId(account, parsed.data.patientId);
  if (!patientId) return Response.json({ error: t("Bu bemorning maʼlumotlari sizga ochiq emas.") }, { status: 403 });
  if (!isOpenAIConfigured()) {
    return Response.json(
      { code: "llm_not_configured", error: t("AI matn generatsiyasi sozlanmagan (OPENAI_API_KEY).") },
      { status: 503 },
    );
  }

  const o = await getPatientOverview(patientId, lang);
  const data = {
    patient: o.patient && { name: o.patient.fullName, age: o.patient.age, condition: o.patient.condition },
    sampleData: o.hasSample,
    today: {
      attempts: o.today.length,
      correct: o.today.filter((a) => (a.familyVerdict ?? a.aiVerdict) === "correct").length,
      averageScore: o.todayAverage,
      words: o.today.map((a) => ({ target: a.target, heard: a.transcript, score: a.score })),
    },
    last7Days: { averageScore: o.avg7, previousWeekAverage: o.avgPrev7, daysPractised: o.activeDays7, attempts: o.attempts7 },
    hardestExercises: o.hardest.map((e) => ({ target: e.target, attempts: e.attempts, averageScore: e.avgScore })),
    familyAgreementPercent: o.agreement,
  };

  try {
    const text = await generateText({
      instructions: summaryInstructions(parsed.data.audience, lang),
      input: `Data (JSON):\n${JSON.stringify(data)}`,
      timeoutMs: 20_000,
      maxRetries: 1,
      maxOutputTokens: 1500,
    });
    return Response.json({ text, token: signText(text) });
  } catch (error) {
    console.error("AI summary failed", error);
    return Response.json({ error: t("Xulosa yaratib boʻlmadi.") }, { status: 502 });
  }
}
