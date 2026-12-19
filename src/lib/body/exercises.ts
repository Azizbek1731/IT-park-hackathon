import type { BodyPart } from "@/db/schema";

/** What the camera measures; see measure.ts. */
export type BodyMeasure = "shoulderRaise" | "elbowBend" | "handOpen" | "pinch" | "kneeRaise" | "legExtend";

/**
 * Arm, hand and leg exercises for hemiparesis after a stroke, done sitting and
 * measured with MediaPipe. Each side is counted on its own, so the weaker side
 * shows up in the numbers.
 *
 * Like the facial ones, the list is a demo prescription: in real use a
 * neurologist or physiotherapist chooses exercises, range and repetitions. Arms
 * stop at shoulder height on purpose: lifting a weak arm higher can hurt the shoulder.
 */
export type BodyExercise = {
  id: string;
  part: BodyPart;
  title: string;
  /** Spoken by the voice guide and shown in large print. */
  instruction: string;
  /** Joint and muscles trained. */
  focus: string;
  emoji: string;
  measure: BodyMeasure;
  unit: "°" | "%";
  /** Range of a healthy movement: the end of the scale. */
  full: number;
  /** The most a joint can do; anything above is a camera error and is cut off. */
  most: number;
  /** Safe upper limit: above it the voice asks to lower the arm. */
  limit?: number;
  /** Range that counts as a repetition once it is held. */
  target: number;
  /** The side returns below this range before the next repetition starts. */
  rest: number;
  reps: number;
  holdMs: number;
};

export const BODY_EXERCISES: BodyExercise[] = [
  {
    id: "side-raise",
    part: "arm",
    title: "Qoʻllarni yonga koʻtarish",
    instruction: "Ikki qoʻlingizni yon tomonga, yelka balandligigacha koʻtaring.",
    focus: "Yelka boʻgʻimi",
    emoji: "🙆",
    measure: "shoulderRaise",
    unit: "°",
    full: 90,
    most: 180,
    limit: 100,
    target: 65,
    rest: 35,
    reps: 3,
    holdMs: 1500,
  },
  {
    id: "elbow-bend",
    part: "arm",
    title: "Tirsakni bukish",
    instruction: "Tirsagingizni bukib, kaftingizni yelkangizga olib keling.",
    focus: "Tirsak boʻgʻimi, biseps",
    emoji: "💪",
    measure: "elbowBend",
    unit: "°",
    full: 140,
    most: 150,
    target: 95,
    rest: 50,
    reps: 3,
    holdMs: 1000,
  },
  {
    id: "hand-open",
    part: "hand",
    title: "Kaftni ochish va yumish",
    instruction: "Barmoqlaringizni yozib, kaftingizni keng oching. Keyin musht qiling.",
    focus: "Kaft, barmoqlarni yozuvchi mushaklar",
    emoji: "🖐️",
    measure: "handOpen",
    unit: "%",
    full: 100,
    most: 100,
    target: 75,
    rest: 40,
    reps: 3,
    holdMs: 1000,
  },
  {
    id: "pinch",
    part: "hand",
    title: "Barmoqlarni tekkizish",
    instruction: "Bosh barmogʻingizni koʻrsatkich barmogʻingizga tekkizing, keyin oching.",
    focus: "Nozik harakat, barmoq uchlari",
    emoji: "👌",
    measure: "pinch",
    unit: "%",
    full: 100,
    most: 100,
    target: 80,
    rest: 45,
    reps: 3,
    holdMs: 800,
  },
  {
    id: "knee-raise",
    part: "leg",
    title: "Tizzani koʻtarish",
    instruction: "Oʻtirgan holda tizzalaringizni navbat bilan koʻtaring.",
    focus: "Son boʻgʻimi",
    emoji: "🦵",
    measure: "kneeRaise",
    unit: "°",
    full: 30,
    most: 60,
    target: 12,
    rest: 5,
    reps: 3,
    holdMs: 1000,
  },
  {
    id: "leg-extend",
    part: "leg",
    title: "Oyoqni yozish",
    instruction: "Oʻtirgan holda oyogʻingizni oldinga yozing, navbat bilan.",
    focus: "Tizza boʻgʻimi, son mushagi",
    emoji: "🦿",
    measure: "legExtend",
    unit: "°",
    full: 75,
    most: 90,
    target: 40,
    rest: 18,
    reps: 3,
    holdMs: 1000,
  },
];

export const exercisesFor = (part: BodyPart) => BODY_EXERCISES.filter((e) => e.part === part);

export const BODY_PARTS: { id: BodyPart; title: string; subtitle: string; setup: string }[] = [
  { id: "arm", title: "Qoʻl", subtitle: "Yelka va tirsak", setup: "Kameradan 1–1,5 metr uzoqda oʻtiring: bosh, yelka va tirsaklaringiz koʻrinsin." },
  { id: "hand", title: "Panja", subtitle: "Kaft va barmoqlar", setup: "Kaftlaringizni kameraga qarating va 40–60 santimetr masofada tuting." },
  { id: "leg", title: "Oyoq", subtitle: "Son va tizza", setup: "Kameradan 2 metr uzoqda, suyanchiqli stulda oʻtiring: oyoq uchigacha koʻrinsin." },
];

export const bodyPart = (id: BodyPart) => BODY_PARTS.find((p) => p.id === id)!;

/** Easy mode asks for less range from patients with marked weakness. */
export const BODY_EASY_FACTOR = 0.6;

/** Voice-guide cues; pre-rendered like every other fixed phrase (scripts/pregen-tts.mts). */
export const BODY_CUES = {
  arm: "Tik oʻtiring, qoʻllaringizni pastga tushiring.",
  hand: "Ikki kaftingizni kameraga koʻrsating.",
  leg: "Stulga suyanib oʻtiring. Oyoqlaringiz toʻliq koʻrinsin.",
  otherSide: "Endi ikkinchi tomon bilan.",
  tooHigh: "Qoʻlingizni yelkadan yuqori koʻtarmang.",
  done: "Mashqlar tugadi. Natijalar vrachga yuborildi.",
} as const;
