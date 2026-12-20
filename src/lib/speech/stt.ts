import { GoogleGenAI } from "@google/genai";
import { toFile } from "openai";
import type { Lang } from "@/i18n/config";
import { getOpenAI } from "@/lib/ai/openai";

export type SttProvider = "gemini" | "openai" | "aisha";

const CONFIGURED: Record<SttProvider, () => boolean> = {
  gemini: () => Boolean(process.env.GEMINI_API_KEY),
  openai: () => Boolean(process.env.OPENAI_API_KEY),
  aisha: () => Boolean(process.env.AISHA_API_KEY),
};

/**
 * A clip is a few seconds long and takes 1–2 s to recognise. A stuck engine is
 * given up after this and the next configured one is asked (no retries).
 */
const TIMEOUT_MS = 15_000;

/**
 * Which speech-to-text engine to use. STT_PROVIDER picks one explicitly;
 * otherwise Gemini (best on conversational Uzbek in uzbek-stt-bench and in our
 * own clips), then OpenAI gpt-4o-transcribe, then Aisha.
 */
export function getSttProvider(): SttProvider | null {
  const preferred = process.env.STT_PROVIDER as SttProvider | undefined;
  if (preferred && CONFIGURED[preferred]?.()) return preferred;
  return (["gemini", "openai", "aisha"] as const).find((p) => CONFIGURED[p]()) ?? null;
}

// The target word is deliberately NOT given to any engine: with it, the model
// tends to "hear" the right answer and the exercise score becomes meaningless.
const SPOKEN: Record<Lang, { name: string; script: string }> = {
  uz: { name: "Uzbek", script: "Uzbek Latin script" },
  ru: { name: "Russian", script: "Russian Cyrillic script" },
  en: { name: "English", script: "English" },
};

const geminiPrompt = (lang: Lang) => `Transcribe this short ${SPOKEN[lang].name} audio clip verbatim in ${SPOKEN[lang].script}.
The speaker is recovering from a stroke and may have a speech impairment.
Write exactly what was said, even if words are incomplete, wrong or mispronounced.
Do not correct, complete or guess intended words. Do not translate.
Output only the transcript. If nothing intelligible was said, output nothing.`;

async function transcribeWithGemini(wav: ArrayBuffer, lang: Lang): Promise<string> {
  // The current Gemini models are served on v1beta; the SDK default (v1) returns 404 for them.
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!,
    httpOptions: { apiVersion: "v1beta", timeout: TIMEOUT_MS },
  });
  const response = await ai.models.generateContent({
    // gemini-3.5-flash-lite: 94/100 on our Uzbek clips in 1.3 s; gemini-3-flash-preview
    // scored 97 but took 3.7 s, too slow for a voice call.
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    contents: [
      {
        role: "user",
        parts: [
          { text: geminiPrompt(lang) },
          { inlineData: { mimeType: "audio/wav", data: Buffer.from(wav).toString("base64") } },
        ],
      },
    ],
    config: { temperature: 0 },
  });
  return (response.text ?? "").trim();
}

async function transcribeWithOpenAI(wav: ArrayBuffer, lang: Lang): Promise<string> {
  const file = await toFile(Buffer.from(wav), "attempt.wav", { type: "audio/wav" });
  const model = process.env.OPENAI_STT_MODEL || "gpt-4o-transcribe";
  // gpt-transcribe accepts a list of language hints. The gpt-4o transcribe family
  // rejects the "uz" code, so the language is named in the prompt instead
  // (the prompt never contains the exercise's target word).
  // Russian and English are standard ISO-639-1 language codes for every model.
  const languageHint = model.startsWith("gpt-transcribe")
    ? { languages: [lang] }
    : lang === "uz"
      ? { prompt: "Oʻzbek tilidagi nutq. Lotin yozuvida, aytilganidek yozing." }
      : { language: lang };
  const result = await getOpenAI().audio.transcriptions.create(
    { model, file, ...languageHint },
    { timeout: TIMEOUT_MS, maxRetries: 0 },
  );
  return (result.text ?? "").trim();
}

async function transcribeWithAisha(wav: ArrayBuffer, lang: Lang): Promise<string> {
  const form = new FormData();
  form.append("audio", new Blob([wav], { type: "audio/wav" }), "attempt.wav");
  form.append("language", lang);
  const response = await fetch("https://back.aisha.group/api/v1/stt/post/", {
    method: "POST",
    headers: { "X-Api-Key": process.env.AISHA_API_KEY!, "Accept-Language": lang },
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Aisha STT ${response.status}: ${await response.text()}`);
  }
  const data = (await response.json()) as { transcript?: string };
  return (data.transcript ?? "").trim();
}

export async function transcribe(wav: ArrayBuffer, provider: SttProvider, lang: Lang = "uz"): Promise<string> {
  if (provider === "gemini") return transcribeWithGemini(wav, lang);
  if (provider === "openai") return transcribeWithOpenAI(wav, lang);
  return transcribeWithAisha(wav, lang);
}

/**
 * The chosen engine first, then every other configured one: an expired or
 * unpaid key on one service must not stop the patient's exercise.
 */
export async function transcribeWithFallback(
  wav: ArrayBuffer,
  lang: Lang = "uz",
): Promise<{ transcript: string; provider: SttProvider }> {
  const first = getSttProvider();
  const order = [first, ...(["gemini", "openai", "aisha"] as const).filter((p) => p !== first && CONFIGURED[p]())];
  let lastError: unknown = new Error("No speech-to-text engine configured");
  for (const provider of order) {
    if (!provider) continue;
    try {
      return { transcript: await transcribe(wav, provider, lang), provider };
    } catch (error) {
      console.error(`STT ${provider} failed, trying the next engine`, error);
      lastError = error;
    }
  }
  throw lastError;
}
