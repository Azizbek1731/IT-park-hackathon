import { getRequestI18n } from "@/i18n/request";
import { apiAccount } from "@/lib/auth/access";
import { hasVoice } from "@/lib/speech/silence";
import { getSttProvider, transcribeWithFallback } from "@/lib/speech/stt";

const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

/** Speech → text for the AI companion. Nothing is stored. */
export async function POST(request: Request) {
  // Paid AI: only for signed-in accounts.
  const account = await apiAccount(["patient", "doctor", "admin"]);
  if (account instanceof Response) return account;
  const { lang, t } = await getRequestI18n();
  const provider = getSttProvider();
  if (!provider) {
    return Response.json(
      { code: "stt_not_configured", error: t("Ovozni tanish sozlanmagan (OPENAI_API_KEY yoki GEMINI_API_KEY).") },
      { status: 503 },
    );
  }
  const audio = (await request.formData()).get("audio");
  if (!(audio instanceof File) || audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: t("Yozuv boʻsh yoki juda uzun.") }, { status: 400 });
  }
  const wav = await audio.arrayBuffer();
  // Silence: the call asks the patient to repeat instead of answering invented words.
  if (!hasVoice(wav)) return Response.json({ transcript: "", provider: null });
  try {
    const { transcript, provider: used } = await transcribeWithFallback(wav, lang);
    return Response.json({ transcript, provider: used });
  } catch (error) {
    console.error("Transcribe failed", error);
    return Response.json({ error: t("Ovozni tanib boʻlmadi.") }, { status: 502 });
  }
}
