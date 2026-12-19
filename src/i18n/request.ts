import { cookies } from "next/headers";
import { DEFAULT_LANG, isLang, LANG_COOKIE, type Lang } from "./config";
import { translator } from "./translate";

/** The visitor's language in Route Handlers, where root params are not available. */
export async function getRequestLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : DEFAULT_LANG;
}

export async function getRequestI18n() {
  const lang = await getRequestLang();
  return { lang, t: translator(lang) };
}
