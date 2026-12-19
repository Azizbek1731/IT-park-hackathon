/**
 * Lists every t("…") key in src/ that has no Russian or English translation.
 *   npx tsx scripts/check-i18n.mts          # report
 *   npx tsx scripts/check-i18n.mts --json   # missing keys as JSON (for filling the dictionaries)
 * Also checks data texts translated with t() outside JSX: phrases, face exercises, verdicts, sample data.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const { ru } = await import("@/i18n/messages/ru");
const { en } = await import("@/i18n/messages/en");
const { COMM_CARDS, FEEDBACK, CALL_PHRASES } = await import("@/lib/phrases");
const { BODY_CUES, BODY_EXERCISES, BODY_PARTS } = await import("@/lib/body/exercises");
const { BODY_REPORT_TEXTS } = await import("@/lib/body/report");
const { FACE_EXERCISES, FACE_CUES } = await import("@/lib/face/exercises");
const { VERDICT_LABEL } = await import("@/lib/verdict");

async function files(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await files(p)));
    else if (/\.(ts|tsx)$/.test(entry.name) && !p.includes(`${path.sep}messages${path.sep}`)) out.push(p);
  }
  return out;
}

const keys = new Set<string>();
// t("…") and translate(lang, "…") with a literal string (the Uzbek text is the key).
const CALL = /\b(?:t|translate\([^,()]+,)\s*\(?\s*"((?:[^"\\]|\\.)*)"/g;
for (const file of await files("src")) {
  const text = await readFile(file, "utf8");
  for (const m of text.matchAll(CALL)) keys.add(JSON.parse(`"${m[1]}"`));
}
// Texts that reach t() through a variable.
const data = [
  ...COMM_CARDS.map((c) => c.text),
  ...Object.values(FEEDBACK),
  ...Object.values(CALL_PHRASES),
  ...FACE_EXERCISES.flatMap((e) => [e.title, e.instruction, e.muscles]),
  ...Object.values(FACE_CUES),
  ...BODY_EXERCISES.flatMap((e) => [e.title, e.instruction, e.focus]),
  ...BODY_PARTS.flatMap((p) => [p.title, p.subtitle, p.setup]),
  ...Object.values(BODY_CUES),
  ...BODY_REPORT_TEXTS,
  ...Object.values(VERDICT_LABEL),
];
for (const d of data) keys.add(d);
// Arrays of labels rendered as t(label) / t(title) / t(text): collect string literals from those files' data arrays.
const ARRAYS = [
  "src/components/app-shell/app-shell.tsx",
  "src/app/[lang]/(marketing)/page.tsx",
  "src/app/[lang]/(marketing)/layout.tsx",
  "src/app/[lang]/(app)/hamroh/page.tsx",
  "src/app/[lang]/(app)/oila/page.tsx",
  "src/components/ai/companion-chat.tsx",
  "src/components/ai/call-screen.tsx",
  "src/components/ai/live-call.tsx",
  "src/components/ai/voice-call.tsx",
  "src/components/dashboard/attempts-table.tsx",
  "src/components/dashboard/progress-area-chart.tsx",
  "src/components/patient/exercise-session.tsx",
  "src/components/face/face-session.tsx",
  "src/components/body/body-session.tsx",
  "src/components/body/body-views.tsx",
  "src/components/doctor/body-section.tsx",
];
const FIELD = /\b(?:label|title|text|name|tip)\s*:\s*"((?:[^"\\]|\\.)*)"|^\s*"((?:[^"\\]|\\.)*[a-zʻ ].*?)",?$/gm;
for (const file of ARRAYS) {
  const text = await readFile(file, "utf8");
  for (const m of text.matchAll(FIELD)) {
    const value = m[1] ?? m[2];
    const tailwind = /(^|\s)-?(px|py|pb|mb|gap|text|flex|rounded|border|font|h|w)-/.test(value ?? "");
    if (value && /[a-zʻʼ]/i.test(value) && !/^[a-z-]+$/.test(value) && !tailwind) keys.add(value);
  }
}

const missing = { ru: [] as string[], en: [] as string[] };
for (const key of keys) {
  if (!/[A-Za-zʻʼ]/.test(key) || /^[a-z]+:/.test(key)) continue;
  if (!(key in ru)) missing.ru.push(key);
  if (!(key in en)) missing.en.push(key);
}
if (process.argv.includes("--json")) console.log(JSON.stringify(missing, null, 1));
else {
  console.log(`${keys.size} keys · missing ru: ${missing.ru.length} · missing en: ${missing.en.length}`);
  for (const k of missing.ru) console.log("  ru:", k);
  for (const k of missing.en.filter((k) => !missing.ru.includes(k))) console.log("  en:", k);
  if (missing.ru.length || missing.en.length) process.exitCode = 1;
}
