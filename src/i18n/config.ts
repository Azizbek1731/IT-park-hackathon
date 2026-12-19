/**
 * Languages of the app. Uzbek is the main one: it is the default and the
 * source text in the code; Russian and English are dictionaries keyed by the
 * Uzbek text (see i18n/messages). The choice lives in the `lang` cookie, so
 * URLs stay the same in every language (/panel, /bemor, ...); a /ru/... or /en/...
 * link opens in that language and remembers it.
 */
export const LANGS = ["uz", "ru", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "uz";
export const LANG_COOKIE = "lang";

export const isLang = (value: unknown): value is Lang =>
  typeof value === "string" && (LANGS as readonly string[]).includes(value);

export const LANG_INFO: Record<Lang, { short: string; name: string; flag: string }> = {
  uz: { short: "UZ", name: "Oʻzbekcha", flag: "🇺🇿" },
  ru: { short: "RU", name: "Русский", flag: "🇷🇺" },
  en: { short: "EN", name: "English", flag: "🇬🇧" },
};

/** How AI prompts name the language the reply must be in. */
export const LANG_PROMPT: Record<Lang, string> = {
  uz: "Uzbek, Latin script (use oʻ, gʻ and ʼ)",
  ru: "Russian (Cyrillic script)",
  en: "English",
};
