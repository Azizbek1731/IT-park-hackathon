import type { Lang } from "./config";
import { format, type Messages, type T, type Vars } from "./format";
import { en } from "./messages/en";
import { ru } from "./messages/ru";

const MESSAGES: Record<Lang, Messages> = { uz: {}, ru, en };

export const messagesFor = (lang: Lang): Messages => MESSAGES[lang];

export function translate(lang: Lang, key: string, vars?: Vars): string {
  return format(MESSAGES[lang], key, vars);
}

export const translator = (lang: Lang): T => (key, vars) => translate(lang, key, vars);
