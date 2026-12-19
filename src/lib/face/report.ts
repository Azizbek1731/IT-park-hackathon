import type { FaceExerciseResult, FaceSlot } from "@/db/schema";
import { LANG_PROMPT, type Lang } from "@/i18n/config";
import { translator } from "@/i18n/translate";
import { formatDateTime } from "@/lib/format";
import { FACE_EXERCISES, SESSIONS_PER_DAY } from "./exercises";
import { weakerSide } from "./scoring";

export type FaceReportInput = {
  patientName: string;
  slot: FaceSlot;
  durationSec: number;
  score: number;
  symmetry: number | null;
  results: FaceExerciseResult[];
  sessionsToday: number;
  createdAt: Date;
  /** Average symmetry over the previous 7 days, for the trend sentence. */
  previousSymmetry: number | null;
};

const uzTitle = (id: string) => FACE_EXERCISES.find((e) => e.id === id)?.title ?? id;

export function reportTitle(input: Pick<FaceReportInput, "slot" | "createdAt">, lang: Lang = "uz") {
  const t = translator(lang);
  return t(input.slot === "ertalab" ? "Yuz mashqlari · ertalabki seans · {date}" : "Yuz mashqlari · kechki seans · {date}", {
    date: formatDateTime(input.createdAt),
  });
}

/** Template report: always available, also the fallback when GPT is not configured. */
export function ruleBasedDoctorReport(i: FaceReportInput, lang: Lang = "uz"): string {
  const t = translator(lang);
  const title = (id: string) => t(uzTitle(id));
  const sorted = [...i.results].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const hardest = sorted.at(-1);
  const incomplete = i.results.filter((r) => r.repsDone < r.repsTarget);
  const side = weakerSide(i.results);
  const minutes = Math.max(1, Math.round(i.durationSec / 60));

  const vars = { name: i.patientName, n: i.results.length, minutes };
  const lines = [
    t(i.slot === "ertalab"
      ? "{name} ertalabki yuz mashqlarini bajardi: {n} ta mashq, {minutes} daqiqa."
      : "{name} kechki yuz mashqlarini bajardi: {n} ta mashq, {minutes} daqiqa.", vars),
    t("Umumiy ball {score}/100", { score: i.score }) +
      (i.symmetry !== null ? t(", oʻrtacha simmetriya {pct}%", { pct: i.symmetry }) : "") +
      (i.symmetry !== null && i.previousSymmetry !== null ? t(" (oldingi 7 kunda {pct}%)", { pct: i.previousSymmetry }) : "") +
      ".",
  ];
  if (best && hardest && best !== hardest) {
    lines.push(
      t("Eng yaxshi: {best} ({bestScore}). Eng qiyin: {hard} ({hardScore}{sym}).", {
        best: title(best.exerciseId),
        bestScore: best.score,
        hard: title(hardest.exerciseId),
        hardScore: hardest.score,
        sym: hardest.symmetry !== null ? t(", simmetriya {pct}%", { pct: hardest.symmetry }) : "",
      }),
    );
  }
  if (side) lines.push(t(side === "chap" ? "Harakat bemorning chap tomonida sezilarli kuchsizroq." : "Harakat bemorning oʻng tomonida sezilarli kuchsizroq."));
  if (incomplete.length) {
    lines.push(
      t("Toʻliq bajarilmagan: {list}.", { list: incomplete.map((r) => `${title(r.exerciseId)} (${r.repsDone}/${r.repsTarget})`).join(", ") }),
    );
  }
  lines.push(t("Bugun {done}/{total} seans bajarildi.", { done: i.sessionsToday, total: SESSIONS_PER_DAY }));
  return lines.join(" ");
}

export function ruleBasedPatientFeedback(score: number, lang: Lang = "uz"): string {
  const t = translator(lang);
  if (score >= 75) return t("Barakalla! Yuz mashqlari juda yaxshi bajarildi.");
  if (score >= 50) return t("Yaxshi ish! Har kuni davom etsak, natija yanada yaxshilanadi.");
  return t("Hechqisi yoʻq, har kungi mashq yordam beradi. Keyingi safar yana urinamiz.");
}

export const faceReportInstructions = (lang: Lang) => `You write two short texts in ${LANG_PROMPT[lang]} about one facial-exercise session of a stroke patient with facial weakness. The data is JSON measured by an on-device face tracker. Use only numbers present in the data; never invent numbers. Never diagnose or suggest medication. No markdown, lists or emojis. Write every word in that language${lang === "uz" ? ': say "ball" (never "score")' : ""}, write symmetry and side values as percentages with "%", and translate data field names instead of copying them.

Return ONLY a JSON object: {"patient": string, "doctor": string}
- "patient": one or two warm, very simple sentences addressed to the patient politely (${lang === "uz" ? '"siz"' : lang === "ru" ? '"вы"' : "you"}), read aloud by a speech synthesizer. Praise effort; at most one number, written as words.
- "doctor": three to five factual sentences for the neurologist: completion, overall score and symmetry with the trend versus previous days, the strongest and the hardest exercise, which side of the patient's face moved less if the data shows it, and incomplete repetitions. If "sample" is true, say in the first sentence that this is sample data.`;
