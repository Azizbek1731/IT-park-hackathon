import { GoogleGenAI } from "@google/genai";
import type { Lang } from "@/i18n/config";
import { getOpenAI } from "@/lib/ai/openai";

/**
 * Uzbek text-to-speech with three engines:
 * 1. Gemini TTS (voice "Achernar"): hosted, ~4 s per sentence, clearest Uzbek in our
 *    round-trip checks. Default when GEMINI_API_KEY is set. When one model's daily quota
 *    is used up, the next model in GEMINI_TTS_MODELS takes over.
 * 2. Navoiy TTS: the open model in our own speech-service (speech-service/),
 *    at SPEECH_SERVICE_URL. Fully local, but 6–14 s per sentence on a laptop CPU.
 * 3. Aisha's hosted API (Gulnoza voice) when AISHA_API_KEY is set.
 * 4. OpenAI (gpt-4o-mini-tts) with OPENAI_API_KEY, the fallback when Gemini is unavailable.
 * TTS_PROVIDER (gemini | openai | navoiy | aisha) picks the first engine to try;
 * if it fails, the next configured engine is used.
 */

const AISHA_BASE = "https://back.aisha.group";
const SPEECH_SERVICE_URL = process.env.SPEECH_SERVICE_URL || "http://127.0.0.1:8008";
/**
 * Best first: on ten Uzbek phrases two recognisers understood flash-lite at 98–99 % and flash at
 * 94–98 %, equally fast. Each model has its own quota (on Tier 1 about 100 requests a day, 10 a minute).
 */
const GEMINI_TTS_MODELS = (process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const GEMINI_TTS_VOICE = process.env.GEMINI_TTS_VOICE || "Achernar";

export type TtsEngine = "gemini" | "openai" | "navoiy" | "aisha";

const OPENAI_TTS_MODEL = process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts";
const OPENAI_TTS_VOICE = process.env.OPENAI_TTS_VOICE || "coral";
export type TtsResult = { audio: ArrayBuffer; engine: TtsEngine };

let navoiyHealth: { ok: boolean; checkedAt: number } | null = null;

/** Cached for 30 s so a stopped speech-service is not hit on every request. */
export async function isNavoiyAvailable(): Promise<boolean> {
  if (navoiyHealth && Date.now() - navoiyHealth.checkedAt < 30_000) return navoiyHealth.ok;
  let ok = false;
  try {
    const response = await fetch(`${SPEECH_SERVICE_URL}/health`, {
      signal: AbortSignal.timeout(1_500),
      cache: "no-store",
    });
    ok = response.ok;
  } catch {
    ok = false;
  }
  navoiyHealth = { ok, checkedAt: Date.now() };
  return ok;
}

/** Configured engines, the preferred one (TTS_PROVIDER) first. Navoiy speaks Uzbek only. */
async function ttsEngines(lang: Lang = "uz"): Promise<TtsEngine[]> {
  const available: TtsEngine[] = [];
  if (process.env.GEMINI_API_KEY) available.push("gemini");
  if (process.env.OPENAI_API_KEY) available.push("openai");
  if (lang === "uz" && (await isNavoiyAvailable())) available.push("navoiy");
  if (process.env.AISHA_API_KEY) available.push("aisha");
  const preferred = process.env.TTS_PROVIDER as TtsEngine | undefined;
  return preferred && available.includes(preferred)
    ? [preferred, ...available.filter((e) => e !== preferred)]
    : available;
}

export async function ttsEngine(): Promise<TtsEngine | null> {
  return (await ttsEngines())[0] ?? null;
}

const LANGUAGE_NAME: Record<Lang, string> = { uz: "Uzbek", ru: "Russian", en: "English" };

/** Gemini takes a delivery style in words instead of emotion presets and a speed number. */
const GEMINI_STYLE: Record<string, string> = {
  warm: "warm, calm, slow and very clear {language}, like a kind nurse talking to an elderly patient",
  calm: "calm, steady, slow and very clear {language}",
  happy: "cheerful and encouraging, slow and very clear {language}",
};
const style = (emotion: string, lang: Lang) => (GEMINI_STYLE[emotion] ?? GEMINI_STYLE.warm).replace("{language}", LANGUAGE_NAME[lang]);

let gemini: GoogleGenAI | null = null;

/** Models whose quota ran out, and when they may be asked again. */
const quotaResetAt = new Map<string, number>();

/** "Please retry in 2h37m50s" → milliseconds; one minute when the message does not say. */
function retryDelay(message: string): number {
  const [, h = 0, m = 0, s = 0] = message.match(/retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i) ?? [];
  return (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 || 60_000;
}

/** Milliseconds until one of the Gemini voice models may be asked again; 0 when one is ready. */
export function geminiQuotaWait(): number {
  return Math.max(0, Math.min(...GEMINI_TTS_MODELS.map((m) => quotaResetAt.get(m) ?? 0)) - Date.now());
}

async function synthesizeGemini(text: string, emotion: string, lang: Lang): Promise<ArrayBuffer> {
  const ready = GEMINI_TTS_MODELS.filter((m) => (quotaResetAt.get(m) ?? 0) <= Date.now());
  let lastError: unknown = new Error("Every Gemini voice model is over its quota");
  for (const model of ready) {
    try {
      return await synthesizeGeminiWith(model, text, emotion, lang);
    } catch (error) {
      if ((error as { status?: number }).status === 429) quotaResetAt.set(model, Date.now() + retryDelay(String((error as Error).message)));
      lastError = error;
    }
  }
  throw lastError;
}

async function synthesizeGeminiWith(model: string, text: string, emotion: string, lang: Lang): Promise<ArrayBuffer> {
  gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { apiVersion: "v1beta" } });
  const interaction = await gemini.interactions.create(
    {
      model,
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text,
              annotations: [{ type: "speech_metadata", style: style(emotion, lang) }],
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: { speech_config: [{ voice: GEMINI_TTS_VOICE }] },
    },
    // No automatic retries: on a used-up quota they only make the patient wait for the next model.
    { timeout: 30_000, maxRetries: 0 },
  );
  const data = interaction.output_audio?.data;
  if (!data) throw new Error("Gemini TTS returned no audio");
  const bytes = Buffer.from(data, "base64"); // WAV (RIFF), 24 kHz mono
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function synthesizeOpenAI(text: string, emotion: string, lang: Lang): Promise<ArrayBuffer> {
  const response = await getOpenAI().audio.speech.create(
    {
      model: OPENAI_TTS_MODEL,
      voice: OPENAI_TTS_VOICE,
      input: text,
      instructions: `Speak in ${LANGUAGE_NAME[lang]}. ${style(emotion, lang)}.`,
      response_format: "wav",
    },
    { timeout: 30_000, maxRetries: 0 },
  );
  return response.arrayBuffer();
}

async function synthesizeNavoiy(text: string, emotion: string, speed: number): Promise<ArrayBuffer> {
  const response = await fetch(`${SPEECH_SERVICE_URL}/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, emotion, speed }),
    // CPU synthesis on a laptop can take several seconds for a sentence.
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Navoiy TTS ${response.status}: ${await response.text()}`);
  return response.arrayBuffer();
}

async function synthesizeAisha(text: string, speed: number, lang: Lang): Promise<ArrayBuffer> {
  const form = new FormData();
  form.append("transcript", text);
  form.append("language", lang);
  form.append("model", "Gulnoza");
  form.append("mood", "Neutral");
  form.append("speed", String(speed));
  const response = await fetch(`${AISHA_BASE}/api/v1/tts/post/`, {
    method: "POST",
    headers: { "X-Api-Key": process.env.AISHA_API_KEY!, "Accept-Language": lang },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Aisha TTS ${response.status}: ${await response.text()}`);
  const { audio_path } = (await response.json()) as { audio_path?: string };
  if (!audio_path) throw new Error("Aisha TTS returned no audio_path");
  const audio = await fetch(new URL(audio_path, AISHA_BASE), { signal: AbortSignal.timeout(20_000) });
  if (!audio.ok) throw new Error(`Aisha TTS audio ${audio.status}`);
  return audio.arrayBuffer();
}

/** Synthesize with a specific engine (used by the pre-render script). */
export async function synthesizeWith(
  engine: TtsEngine,
  text: string,
  { emotion = "warm", speed = 0.9, lang = "uz" }: { emotion?: string; speed?: number; lang?: Lang } = {},
): Promise<ArrayBuffer> {
  if (engine === "gemini") return synthesizeGemini(text, emotion, lang);
  if (engine === "openai") return synthesizeOpenAI(text, emotion, lang);
  if (engine === "navoiy") return synthesizeNavoiy(text, emotion, speed);
  return synthesizeAisha(text, speed, lang);
}

/**
 * Recent speech, so that replaying a phrase is instant and not paid for twice.
 * Bounded by bytes, not by entries: WAV takes 48 KB a second, and the server's
 * memory is shared with other projects. The least recently used goes first.
 */
const MAX_CACHE_BYTES = 32 * 1024 * 1024;
const MAX_ENTRY_BYTES = 4 * 1024 * 1024;
const cache = new Map<string, TtsResult>();
let cacheBytes = 0;

function recall(key: string): TtsResult | undefined {
  const hit = cache.get(key);
  if (hit) {
    // Back to the end of the Map, whose first key is the least recently used one.
    cache.delete(key);
    cache.set(key, hit);
  }
  return hit;
}

function remember(key: string, result: TtsResult) {
  if (result.audio.byteLength > MAX_ENTRY_BYTES) return;
  cache.set(key, result);
  cacheBytes += result.audio.byteLength;
  for (const [oldest, { audio }] of cache) {
    if (cacheBytes <= MAX_CACHE_BYTES) break;
    cache.delete(oldest);
    cacheBytes -= audio.byteLength;
  }
}

/** Speech being made right now: whoever asks for the same phrase meanwhile waits for it too. */
const pending = new Map<string, Promise<TtsResult>>();

/** Speech slightly slower than normal is easier to follow for patients with aphasia. */
export async function synthesize(
  text: string,
  { emotion = "warm", speed = 0.9, lang = "uz" }: { emotion?: string; speed?: number; lang?: Lang } = {},
): Promise<TtsResult> {
  const engines = await ttsEngines(lang);
  if (!engines.length) throw new TtsUnavailableError();
  const key = `${lang}|${emotion}|${speed}|${text}`;
  const hit = recall(key);
  if (hit) return hit;

  let job = pending.get(key);
  if (!job) {
    job = synthesizeWithFirstWorking(engines, text, { emotion, speed, lang })
      .then((result) => {
        remember(key, result);
        return result;
      })
      .finally(() => pending.delete(key));
    pending.set(key, job);
  }
  return job;
}

/** An expired or unpaid key on one service falls through to the next engine. */
async function synthesizeWithFirstWorking(
  engines: TtsEngine[],
  text: string,
  options: { emotion: string; speed: number; lang: Lang },
): Promise<TtsResult> {
  let lastError: unknown;
  for (const engine of engines) {
    try {
      return { audio: await synthesizeWith(engine, text, options), engine };
    } catch (error) {
      console.error(`TTS ${engine} failed, trying the next engine`, error);
      lastError = error;
    }
  }
  throw lastError;
}

export class TtsUnavailableError extends Error {
  constructor() {
    super("No TTS engine available");
  }
}
