/**
 * Pre-renders every fixed phrase (exercises, communication cards, feedback,
 * facial and body exercise cues, call phrases) into public/audio/tts/ and writes
 * src/lib/tts-manifest.json, so the app plays them as static files: instant,
 * cacheable, and working on a deployment without any TTS key or service.
 *
 * Usage:
 *   npm run tts:pregen                       # missing phrases in every language, engine from .env.local
 *   npm run tts:pregen -- --force            # redo everything
 *   npm run tts:pregen -- --engine=navoiy    # gemini | navoiy | aisha (Navoiy: Uzbek only)
 *   npm run tts:pregen -- --lang=ru          # one language: uz | ru | en
 *
 * Uzbek files stay in public/audio/tts/; Russian and English go to public/audio/tts/ru|en/
 * and are keyed "ru/<id>", "en/<id>" in the manifest (see src/lib/audio/phrase-url.ts).
 */
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });

const { EXERCISES } = await import("@/db/seed");
const { BODY_CUES, BODY_EXERCISES } = await import("@/lib/body/exercises");
const { FACE_CUES, FACE_EXERCISES } = await import("@/lib/face/exercises");
const { CALL_PHRASES, COMM_CARDS, FEEDBACK } = await import("@/lib/phrases");
const { geminiQuotaWait, synthesizeWith, ttsEngine } = await import("@/lib/speech/tts");
const { translate } = await import("@/i18n/translate");
const { exerciseTarget } = await import("@/lib/exercise-i18n");
const { LANGS, isLang } = await import("@/i18n/config");
type Lang = (typeof LANGS)[number];
type Engine = "gemini" | "navoiy" | "aisha";

const OUT_DIR = path.join(process.cwd(), "public", "audio", "tts");
const MANIFEST = path.join(process.cwd(), "src", "lib", "tts-manifest.json");
const force = process.argv.includes("--force");
const engineArg = process.argv.find((a) => a.startsWith("--engine="))?.split("=")[1] as Engine | undefined;
const engine = engineArg ?? (await ttsEngine());
if (!engine) {
  console.error("No TTS engine available: set GEMINI_API_KEY, start speech-service, or set AISHA_API_KEY.");
  process.exit(1);
}

const langArg = process.argv.find((a) => a.startsWith("--lang="))?.split("=")[1];
const langs: readonly Lang[] = isLang(langArg) ? [langArg] : LANGS;

/** Every fixed phrase in one language; Uzbek keeps its original file names and ids. */
type Phrase = { id: string; file: string; text: string; lang: Lang };
function phrasesFor(lang: Lang): Phrase[] {
  const t = (text: string) => translate(lang, text);
  const base = [
    ...EXERCISES.map((e) => ({ id: `ex:${e.id}`, file: `ex-${e.id}.wav`, text: exerciseTarget(e.id, e.target, lang) })),
    ...COMM_CARDS.map((c) => ({ id: `card:${c.id}`, file: `card-${c.id}.wav`, text: t(c.text) })),
    ...Object.entries(FEEDBACK).map(([key, text]) => ({ id: `fb:${key}`, file: `fb-${key}.wav`, text: t(text) })),
    ...Object.entries(CALL_PHRASES).map(([key, text]) => ({ id: `call:${key}`, file: `call-${key}.wav`, text: t(text) })),
    ...FACE_EXERCISES.map((e) => ({ id: `face:${e.id}`, file: `face-${e.id}.wav`, text: t(e.instruction) })),
    ...Object.entries(FACE_CUES).map(([key, text]) => ({ id: `fc:${key}`, file: `fc-${key}.wav`, text: t(text) })),
    ...BODY_EXERCISES.map((e) => ({ id: `body:${e.id}`, file: `body-${e.id}.wav`, text: t(e.instruction) })),
    ...Object.entries(BODY_CUES).map(([key, text]) => ({ id: `bc:${key}`, file: `bc-${key}.wav`, text: t(text) })),
  ];
  return lang === "uz" ? base.map((p) => ({ ...p, lang })) : base.map((p) => ({ ...p, lang, id: `${lang}/${p.id}`, file: `${lang}/${p.file}` }));
}
const phrases = langs.flatMap(phrasesFor);

const exists = (p: string) => access(p).then(() => true, () => false);

for (const lang of langs) await mkdir(lang === "uz" ? OUT_DIR : path.join(OUT_DIR, lang), { recursive: true });
// Keep entries of languages not rendered in this run.
const manifest: Record<string, string> = await readFile(MANIFEST, "utf8").then((t) => JSON.parse(t), () => ({}));
console.log(`engine: ${engine}`);

/** Waits out a per-minute limit; a used-up daily quota is reported instead. */
async function render(p: Phrase): Promise<ArrayBuffer> {
  // Navoiy only speaks Uzbek: other languages fall back to Gemini.
  const use = p.lang !== "uz" && engine === "navoiy" ? "gemini" : engine!;
  for (;;) {
    try {
      return await synthesizeWith(use, p.text, { lang: p.lang });
    } catch (error) {
      const wait = use === "gemini" ? geminiQuotaWait() : 0;
      if (wait === 0 || wait > 90_000) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait + 500));
    }
  }
}

for (const [i, p] of phrases.entries()) {
  const target = path.join(OUT_DIR, p.file);
  const url = `/audio/tts/${p.file}`;
  if (!force && (await exists(target))) {
    manifest[p.id] = url;
    console.log(`[${i + 1}/${phrases.length}] skip  ${p.id}`);
    continue;
  }
  const started = Date.now();
  try {
    const audio = await render(p);
    await writeFile(target, Buffer.from(audio));
    manifest[p.id] = url;
    console.log(`[${i + 1}/${phrases.length}] ok    ${p.id}  (${((Date.now() - started) / 1000).toFixed(1)} s)  «${p.text}»`);
  } catch (error) {
    console.error(`[${i + 1}/${phrases.length}] FAIL  ${p.id}: ${(error as Error).message}`);
    if (await exists(target)) manifest[p.id] = url; // keep the previous recording
  }
}

await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`\n${Object.keys(manifest).length}/${phrases.length} phrases in ${path.relative(process.cwd(), MANIFEST)}`);
