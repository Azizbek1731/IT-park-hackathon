import type { Lang } from "@/i18n/config";
import manifest from "@/lib/tts-manifest.json";

/** Phrases pre-rendered into /public (scripts/pregen-tts.mts); Russian and English ones are keyed "ru/…", "en/…". */
const PRERENDERED = manifest as Record<string, string>;

const key = (id: string, lang: Lang) => (lang === "uz" ? id : `${lang}/${id}`);

export const prerenderedUrl = (id: string, lang: Lang): string | null => PRERENDERED[key(id, lang)] ?? null;

/** The static file when there is one, else /api/tts (the language is in the URL, so caches never mix languages). */
export function phraseUrl(id: string, lang: Lang): string {
  return prerenderedUrl(id, lang) ?? `/api/tts?id=${encodeURIComponent(id)}&lang=${lang}`;
}
