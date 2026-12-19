import { lang as rootLang } from "next/root-params";
import { DEFAULT_LANG, isLang, type Lang } from "./config";
import { translator } from "./translate";

/** The page's language (the [lang] root segment the proxy rewrote to). Server Components only. */
export async function getLang(): Promise<Lang> {
  const value = await rootLang();
  return isLang(value) ? value : DEFAULT_LANG;
}

export async function getI18n() {
  const lang = await getLang();
  return { lang, t: translator(lang) };
}
