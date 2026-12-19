import type { NextRequest } from "next/server";
import { z } from "zod";
import { isLang, type Lang } from "@/i18n/config";
import { getRequestI18n } from "@/i18n/request";
import { verifyText } from "@/lib/ai/sign";
import { exerciseTarget } from "@/lib/exercise-i18n";
import { resolvePhrase } from "@/lib/phrases";
import { getExercise } from "@/lib/plan";
import { synthesize, TtsUnavailableError } from "@/lib/speech/tts";

async function speak(text: string, lang: Lang, emotion?: string, cacheable = true) {
  const { t } = await getRequestI18n();
  try {
    const { audio, engine } = await synthesize(text, { emotion, lang });
    return new Response(audio, {
      headers: {
        "Content-Type": "audio/wav",
        "X-TTS-Engine": engine,
        "Cache-Control": cacheable ? "public, max-age=31536000, immutable" : "no-store",
      },
    });
  } catch (error) {
    if (error instanceof TtsUnavailableError) {
      return Response.json(
        { code: "tts_not_configured", error: t("Ovoz sintezi ishlamayapti: OPENAI_API_KEY, GEMINI_API_KEY yoki Navoiy servisi kerak.") },
        { status: 503 },
      );
    }
    console.error("TTS failed", error);
    return Response.json({ error: t("Ovoz yaratib boʻlmadi.") }, { status: 502 });
  }
}

/** GET /api/tts?id=ex:suv&lang=ru → speech for one known phrase (exercise, card, feedback). */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  // The language is in the URL (the response is cached for a year), else the visitor's cookie.
  const param = request.nextUrl.searchParams.get("lang");
  const { lang: cookieLang, t } = await getRequestI18n();
  const lang = isLang(param) ? param : cookieLang;
  // Words a therapist added live in the database, not in the built-in phrase list.
  const custom = id.startsWith("ex:") ? await getExercise(id.slice(3)) : undefined;
  const text = resolvePhrase(id, lang) ?? (custom ? exerciseTarget(custom.id, custom.target, lang) : null);
  if (!text) return Response.json({ error: t("Nomaʼlum ibora.") }, { status: 404 });
  return speak(text, lang);
}

const SignedText = z.object({
  text: z.string().min(1).max(400),
  token: z.string().min(10),
  emotion: z.enum(["warm", "calm", "happy"]).optional(),
});

/** POST /api/tts {text, token} → speech for text our own AI endpoints produced and signed. */
export async function POST(request: Request) {
  const { lang, t } = await getRequestI18n();
  const parsed = SignedText.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !verifyText(parsed.data.text, parsed.data.token)) {
    return Response.json({ error: t("Imzosiz matnni ovozlashtirib boʻlmaydi.") }, { status: 403 });
  }
  return speak(parsed.data.text, lang, parsed.data.emotion, false);
}
