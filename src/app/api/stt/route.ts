import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { apiAccount } from "@/lib/auth/access";
import { exerciseTarget } from "@/lib/exercise-i18n";
import { getExercise } from "@/lib/plan";
import { scoreAttempt, verdictFromScore } from "@/lib/scoring";
import { hasVoice } from "@/lib/speech/silence";
import { getSttProvider, transcribeWithFallback, type SttProvider } from "@/lib/speech/stt";

const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // ~60 s of 16 kHz mono WAV

/**
 * Receives one exercise attempt as WAV, transcribes it, scores it against the
 * exercise target and stores the attempt for the family and doctor views.
 */
export async function POST(request: Request) {
  const account = await apiAccount(["patient"]);
  if (account instanceof Response) return account;
  const { lang, t } = await getRequestI18n();
  const provider = getSttProvider();
  if (!provider) {
    return Response.json(
      {
        code: "stt_not_configured",
        error: t("Ovozni tanish sozlanmagan. .env.local fayliga OPENAI_API_KEY yoki GEMINI_API_KEY kiriting."),
      },
      { status: 503 },
    );
  }

  const form = await request.formData();
  const audio = form.get("audio");
  const exerciseId = form.get("exerciseId");
  // From the database: the therapist may have added the patient's own words.
  const exercise = typeof exerciseId === "string" ? await getExercise(exerciseId) : undefined;
  if (!(audio instanceof File) || !exercise) {
    return Response.json({ error: t("Audio yoki mashq topilmadi.") }, { status: 400 });
  }
  if (audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: t("Yozuv boʻsh yoki juda uzun.") }, { status: 413 });
  }

  const wav = await audio.arrayBuffer();
  if (!hasVoice(wav)) {
    // Not scored and not saved: on silence the speech model would invent words.
    return Response.json(
      { code: "no_voice", error: t("Ovoz eshitilmadi. Mikrofonga yaqinroq, balandroq gapirib qayta urinib koʻring.") },
      { status: 422 },
    );
  }

  let transcript: string;
  let usedProvider: SttProvider;
  try {
    ({ transcript, provider: usedProvider } = await transcribeWithFallback(wav, lang));
  } catch (error) {
    console.error("STT failed", error);
    return Response.json(
      { error: t("Ovozni tanib boʻlmadi. Qayta urinib koʻring yoki natijani qoʻlda belgilang.") },
      { status: 502 },
    );
  }

  // Scored against the word in the language the patient practises in.
  const score = scoreAttempt(transcript, exerciseTarget(exercise.id, exercise.target, lang));
  const verdict = verdictFromScore(score);
  const db = await getDb();
  const [row] = await db
    .insert(attempts)
    .values({
      patientId: account.patientId!,
      exerciseId: exercise.id,
      transcript,
      score,
      aiVerdict: verdict,
      sttProvider: usedProvider,
    })
    .returning({ id: attempts.id });

  return Response.json({ attemptId: row.id, transcript, score, verdict, provider: usedProvider });
}
