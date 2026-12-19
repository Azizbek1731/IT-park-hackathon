"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LANG, LANG_COOKIE, type Lang } from "./config";
import { format, type Messages, type T } from "./format";

const I18nContext = createContext<{ lang: Lang; t: T }>({ lang: DEFAULT_LANG, t: (key, vars) => format({}, key, vars) });

/** Gets only the current language's dictionary from the server layout. */
export function I18nProvider({ lang, messages, children }: { lang: Lang; messages: Messages; children: ReactNode }) {
  const t = useCallback<T>((key, vars) => format(messages, key, vars), [messages]);
  const value = useMemo(() => ({ lang, t }), [lang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);

/** Remembers the language for a year and reloads, so every server-rendered part switches too. */
export function switchLang(lang: Lang) {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
