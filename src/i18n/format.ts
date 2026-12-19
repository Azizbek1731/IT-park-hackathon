export type Vars = Record<string, string | number>;
export type Messages = Record<string, string>;
export type T = (key: string, vars?: Vars) => string;

/** The dictionary's language, for plural rules (stored in the dictionary itself). */
export const LOCALE_KEY = "__locale";

/** Order of plural forms in `{n:one|few|many}` (Russian) and `{n:one|other}` (English). */
const ORDER: Record<string, Intl.LDMLPluralRule[]> = {
  ru: ["one", "few", "many"],
  en: ["one", "other"],
};

function plural(locale: string, n: number, forms: string[]): string {
  const category = new Intl.PluralRules(locale).select(n);
  const order = ORDER[locale] ?? ["other"];
  const index = order.indexOf(category);
  return forms[index >= 0 ? index : forms.length - 1] ?? forms[0];
}

/**
 * The translation of `key` (the Uzbek text) with {placeholders} filled; Uzbek when there is none.
 * `{n:form1|form2|…}` picks the plural form for the number in `n`.
 */
export function format(messages: Messages, key: string, vars?: Vars): string {
  const text = messages[key] ?? key;
  if (!vars) return text;
  const locale = messages[LOCALE_KEY] ?? "uz";
  return text
    .replace(/\{(\w+):([^}]+)\}/g, (match, name: string, forms: string) =>
      name in vars ? plural(locale, Number(vars[name]), forms.split("|")) : match,
    )
    .replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}
