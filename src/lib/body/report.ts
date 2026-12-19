import type { BodyExerciseResult, BodyPart } from "@/db/schema";
import { LANG_PROMPT, type Lang } from "@/i18n/config";
import { translator } from "@/i18n/translate";
import { formatDateTime } from "@/lib/format";
import { BODY_EXERCISES } from "./exercises";
import { weakerBodySide } from "./scoring";

export type BodyReportInput = {
  patientName: string;
  part: BodyPart;
  durationSec: number;
  score: number;
  symmetry: number | null;
  results: BodyExerciseResult[];
  createdAt: Date;
};

// Whole sentences per part, because word endings differ between the languages.
const TITLE: Record<BodyPart, string> = {
  arm: "Qoʻl mashqlari · {date}",
  hand: "Panja mashqlari · {date}",
  leg: "Oyoq mashqlari · {date}",
};
const DID: Record<BodyPart, string> = {
  arm: "{name} qoʻl mashqlarini bajardi: {n} ta mashq, {minutes} daqiqa.",
  hand: "{name} panja mashqlarini bajardi: {n} ta mashq, {minutes} daqiqa.",
  leg: "{name} oyoq mashqlarini bajardi: {n} ta mashq, {minutes} daqiqa.",
};

/** Every template sentence chosen by part, for the translation check. */
export const BODY_REPORT_TEXTS = [...Object.values(TITLE), ...Object.values(DID)];

const exercise = (id: string) => BODY_EXERCISES.find((e) => e.id === id);

export const bodyReportTitle = (input: Pick<BodyReportInput, "part" | "createdAt">, lang: Lang = "uz") =>
  translator(lang)(TITLE[input.part], { date: formatDateTime(input.createdAt) });

/** Template report: always available, also the fallback when GPT is not configured. */
export function ruleBasedBodyReport(i: BodyReportInput, lang: Lang = "uz"): string {
  const t = translator(lang);
  const title = (id: string) => t(exercise(id)?.title ?? id);
  const lines = [
    t(DID[i.part], { name: i.patientName, n: i.results.length, minutes: Math.max(1, Math.round(i.durationSec / 60)) }),
    t("Umumiy ball {score}/100", { score: i.score }) + (i.symmetry !== null ? t(", chap va oʻng nisbati {pct}%", { pct: i.symmetry }) : "") + ".",
    ...i.results.map((r) => {
      const unit = exercise(r.exerciseId)?.unit ?? "";
      return t("{title}: chap {left}, oʻng {right}.", { title: title(r.exerciseId), left: `${r.left.range}${unit}`, right: `${r.right.range}${unit}` });
    }),
  ];
  const weaker = weakerBodySide(i.results);
  if (weaker) lines.push(t(weaker === "left" ? "Harakat bemorning chap tomonida sezilarli kuchsizroq." : "Harakat bemorning oʻng tomonida sezilarli kuchsizroq."));
  const incomplete = i.results.filter((r) => Math.min(r.left.reps, r.right.reps) < r.repsTarget);
  if (incomplete.length) {
    lines.push(t("Toʻliq bajarilmagan: {list}.", {
      list: incomplete.map((r) => `${title(r.exerciseId)} (${t("chap {left}, oʻng {right}", { left: `${r.left.reps}/${r.repsTarget}`, right: `${r.right.reps}/${r.repsTarget}` })})`).join(", "),
    }));
  }
  return lines.join(" ");
}

export function ruleBasedBodyFeedback(score: number, lang: Lang = "uz"): string {
  const t = translator(lang);
  if (score >= 75) return t("Barakalla! Mashqlar juda yaxshi bajarildi.");
  if (score >= 50) return t("Yaxshi ish! Har kuni davom etsak, natija yanada yaxshilanadi.");
  return t("Hechqisi yoʻq, har kungi mashq yordam beradi. Keyingi safar yana urinamiz.");
}

export const bodyReportInstructions = (lang: Lang) => `You write two short texts in ${LANG_PROMPT[lang]} about one arm, hand or leg exercise session of a stroke patient with one-sided weakness. The data is JSON measured by an on-device camera tracker: for each exercise the widest range each side held (degrees, or percent of a full hand movement), what a healthy range would be, and the repetitions. Use only numbers present in the data; never invent numbers. Never diagnose or suggest medication, and never change the exercises. No markdown, lists or emojis. Write every word in that language${lang === "uz" ? ': say "ball" (never "score"), "daraja" for degrees' : ""}, and translate data field names instead of copying them.

Return ONLY a JSON object: {"patient": string, "doctor": string}
- "patient": one or two warm, very simple sentences addressed to the patient politely (${lang === "uz" ? '"siz"' : lang === "ru" ? '"вы"' : "you"}), read aloud by a speech synthesizer. Praise the effort of practising, and never say that the body became stronger or healthier; at most one number, written as words.
- "doctor": three to five factual sentences for the neurologist or physiotherapist: what was done, the overall score, the range of the left and the right side in each exercise, which side moved less and by how much, the change against the previous week if given, and incomplete repetitions.`;
