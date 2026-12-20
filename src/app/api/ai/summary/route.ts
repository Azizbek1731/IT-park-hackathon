import { z } from "zod";
import { DEMO_PATIENT_ID } from "@/db/seed";
import { getRequestI18n } from "@/i18n/request";
import { generateText, isOpenAIConfigured } from "@/lib/ai/openai";
import { summaryInstructions } from "@/lib/ai/companion";
import { signText } from "@/lib/ai/sign";
import { getPatientOverview } from "@/lib/overview";

const Summary = z.object({ audience: z.enum(["family", "doctor"]) });

/** GPT writes a short note from the real numbers; the client voices it (Gemini TTS or Navoiy). */
export async function POST(request: Request) {
  const { lang, t } = await getRequestI18n();
  const parsed = Summary.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  }
  if (!isOpenAIConfigured()) {
    return Response.json(
      { code: "llm_not_configured", error: t("AI matn generatsiyasi sozlanmagan (OPENAI_API_KEY).") },
      { status: 503 },
    );
  }

  const o = await getPatientOverview(DEMO_PATIENT_ID, lang);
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
