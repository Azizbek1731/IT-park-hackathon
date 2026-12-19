"use client";

import { LANGS, LANG_INFO } from "@/i18n/config";
import { switchLang, useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";

/** UZ · RU · EN segmented switch; the choice is kept in a cookie for the whole site. */
export function LangSwitcher({ className }: { className?: string }) {
  const { lang, t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t("Til")}
      className={cn("inline-flex shrink-0 items-center rounded-full border border-border bg-surface-2 p-0.5", className)}
    >
      {LANGS.map((code) => {
        const active = code === lang;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={active}
            title={LANG_INFO[code].name}
            onClick={() => (active ? undefined : switchLang(code))}
            className={cn(
              "h-7 min-w-8 rounded-full px-1.5 text-xs font-bold tracking-wide transition-colors sm:min-w-9 sm:px-2",
              active ? "bg-grad-brand text-white shadow-sm" : "text-muted hover:text-text",
            )}
          >
            {LANG_INFO[code].short}
          </button>
        );
      })}
    </div>
  );
}
