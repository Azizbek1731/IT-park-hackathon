import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  type LiveConnectConfig,
} from "@google/genai";
import { LANG_PROMPT, type Lang } from "@/i18n/config";
import { translate } from "@/i18n/translate";
import { companionInstructions } from "./companion";
import { FEEDBACK } from "@/lib/phrases";

/**
 * Real-time voice call through the Gemini Live API: the browser streams
 * microphone audio and gets spoken Uzbek back in ~1 s, instead of the
 * transcribe → GPT → TTS chain (~10 s per turn).
 */
/**
 * Best first. Both followed the safety rules in every test call and answered in 0.2–0.4 s;
 * gemini-4-live was a little faster and its Uzbek a little clearer.
 */
const LIVE_MODELS = (process.env.GEMINI_LIVE_MODEL || "gemini-4-live,gemini-3.8-live")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const VOICE = process.env.GEMINI_TTS_VOICE || "Achernar";

export function isLiveConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

/** Words the caption recognizer should expect; without them it sometimes hears Turkish. */
const UZBEK_VOCABULARY = [
  "Karim aka", "Dilnoza", "mashq", "mashqlar", "charchadim", "lekin", "qilmoqchiman", "bugun", "biroz",
  "ogʻriyapti", "boshim", "suv", "dori", "non", "choy", "rahmat", "yaxshi", "yomon", "yoʻq", "ha",
  "vrach", "shifokor", "logoped", "hamshira", "uyqu", "ovqat", "qizim", "oʻgʻlim", "nevaram",
];

export type Turn = { role: "user" | "assistant"; content: string };

/**
 * The whole session configuration. It is locked into the ephemeral token, so a
 * browser cannot swap the safety instructions or the voice.
 */
/** Speech-recognition locale of the call captions. */
const SPEECH_LOCALE: Record<Lang, string> = { uz: "uz-UZ", ru: "ru-RU", en: "en-US" };

/** How the emergency number is said aloud; left to itself the model sometimes garbles it. */
const EMERGENCY_SPOKEN: Record<Lang, string> = { uz: "bir yuz uch", ru: "сто три", en: "one zero three" };

export function liveConfig(silenceMs: number, history: Turn[], lang: Lang = "uz"): LiveConnectConfig {
  const recent = history
    .slice(-6)
    .map((t) => `${t.role === "user" ? "Patient" : "You"}: ${t.content}`)
    .join("\n");
  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: `${companionInstructions(lang)}

This is a live phone-like voice call. The patient speaks ${LANG_PROMPT[lang]}; always answer in that language (${SPEECH_LOCALE[lang]}).
Reply with one short sentence, optionally followed by one very short yes/no question. Speak slowly and clearly.
If the patient says something unclear, kindly ask them to repeat. Never answer in another language.
Say the emergency number 103 exactly as "${EMERGENCY_SPOKEN[lang]}".
You have already greeted the patient with: "${translate(lang, FEEDBACK.greeting)}". Do not greet again.${
      recent ? `\n\nEarlier in this conversation:\n${recent}` : ""
    }`,
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
    inputAudioTranscription:
      lang === "uz" ? { languageCodes: ["uz-UZ"], customVocabulary: UZBEK_VOCABULARY } : { languageCodes: [SPEECH_LOCALE[lang]] },
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: {
        // Stroke patients pause mid-sentence: do not end the turn eagerly.
        startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
        endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
        prefixPaddingMs: 300,
        silenceDurationMs: silenceMs,
      },
    },
  };
}

/** A single-use token, valid to open one session within a minute, locked to the model and `config`. */
export async function createLiveToken(config: LiveConnectConfig): Promise<{ token: string; model: string }> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { apiVersion: "v1beta" } });
  let lastError: unknown;
  for (const model of LIVE_MODELS) {
    try {
      const token = await ai.authTokens.create({
        config: {
          uses: 1,
          expireTime: new Date(Date.now() + 30 * 60_000).toISOString(),
          newSessionExpireTime: new Date(Date.now() + 60_000).toISOString(),
          liveConnectConstraints: { model, config },
        },
      });
      if (!token.name) throw new Error("Gemini returned no ephemeral token");
      return { token: token.name, model };
    } catch (error) {
      console.error(`Live token for ${model} failed`, error);
      lastError = error;
    }
  }
  throw lastError;
}
