import type { Lang } from "@/i18n/config";

/**
 * The built-in exercises in Russian and English: the word the patient says
 * (scored against what they said, and voiced by TTS) and the hint under the
 * picture. Words a therapist adds for one patient are kept as typed.
 */
const EXERCISE_TEXT: Record<string, Record<Exclude<Lang, "uz">, { target: string; hint: string }>> = {
  suv: { ru: { target: "вода", hint: "Пьём, когда хочется пить" }, en: { target: "water", hint: "We drink it when we are thirsty" } },
  non: { ru: { target: "хлеб", hint: "Всегда стоит на столе" }, en: { target: "bread", hint: "Always on the table" } },
  choy: { ru: { target: "чай", hint: "Горячий напиток в пиале" }, en: { target: "tea", hint: "A hot drink in a cup" } },
  olma: { ru: { target: "яблоко", hint: "Красный или зелёный фрукт" }, en: { target: "apple", hint: "A red or green fruit" } },
  dori: { ru: { target: "лекарство", hint: "Его выписывает врач" }, en: { target: "medicine", hint: "The doctor prescribes it" } },
  telefon: { ru: { target: "телефон", hint: "По нему звоним" }, en: { target: "phone", hint: "We make calls with it" } },
  kitob: { ru: { target: "книга", hint: "Листаем и читаем" }, en: { target: "book", hint: "We turn its pages and read" } },
  salom: { ru: { target: "Здравствуйте", hint: "Здороваемся" }, en: { target: "Hello, how are you", hint: "We greet someone" } },
  rahmat: { ru: { target: "Большое спасибо", hint: "Благодарим" }, en: { target: "Thank you very much", hint: "We say thank you" } },
  "suv-ichaman": { ru: { target: "Я пью воду", hint: "Простая фраза" }, en: { target: "I drink water", hint: "A simple sentence" } },
  havo: { ru: { target: "Сегодня хорошая погода", hint: "О погоде" }, en: { target: "The weather is nice today", hint: "About the weather" } },
};

export function exerciseTarget(id: string, uzTarget: string, lang: Lang): string {
  return lang === "uz" ? uzTarget : (EXERCISE_TEXT[id]?.[lang].target ?? uzTarget);
}

/** The exercise with target and hint in `lang` (unchanged for Uzbek and for the therapist's own words). */
export function localizeExercise<E extends { id: string; target: string; hint?: string }>(exercise: E, lang: Lang): E {
  if (lang === "uz") return exercise;
  const text = EXERCISE_TEXT[exercise.id]?.[lang];
  if (!text) return exercise;
  return { ...exercise, target: text.target, ...("hint" in exercise ? { hint: text.hint } : {}) };
}
