import type { Exercise } from "@/db/schema";

/**
 * Plain demo data, kept apart from db/seed.ts: the phrases need the word list in
 * the browser too, and from there it brought the database library into /hamroh.
 */
export const DEMO_PATIENT_ID = "demo-patient";

export const EXERCISES: Exercise[] = [
  { id: "suv", kind: "naming", target: "suv", emoji: "💧", hint: "Chanqaganda ichamiz", difficulty: 1, sortOrder: 1 },
  { id: "non", kind: "naming", target: "non", emoji: "🍞", hint: "Dasturxonning boshida turadi", difficulty: 1, sortOrder: 2 },
  { id: "choy", kind: "naming", target: "choy", emoji: "🍵", hint: "Issiq ichimlik, piyolada", difficulty: 1, sortOrder: 3 },
  { id: "olma", kind: "naming", target: "olma", emoji: "🍎", hint: "Qizil yoki yashil meva", difficulty: 1, sortOrder: 4 },
  { id: "dori", kind: "naming", target: "dori", emoji: "💊", hint: "Shifokor yozib beradi", difficulty: 1, sortOrder: 5 },
  { id: "telefon", kind: "naming", target: "telefon", emoji: "📱", hint: "Qoʻngʻiroq qilamiz", difficulty: 2, sortOrder: 6 },
  { id: "kitob", kind: "naming", target: "kitob", emoji: "📖", hint: "Varaqlab oʻqiymiz", difficulty: 2, sortOrder: 7 },
  { id: "salom", kind: "repeat", target: "Assalomu alaykum", emoji: "👋", hint: "Salomlashamiz", difficulty: 2, sortOrder: 8 },
  { id: "rahmat", kind: "repeat", target: "Katta rahmat", emoji: "🙏", hint: "Minnatdorchilik bildiramiz", difficulty: 2, sortOrder: 9 },
  { id: "suv-ichaman", kind: "repeat", target: "Men suv ichaman", emoji: "🥛", hint: "Oddiy gap", difficulty: 3, sortOrder: 10 },
  { id: "havo", kind: "repeat", target: "Bugun havo yaxshi", emoji: "☀️", hint: "Ob-havo haqida", difficulty: 3, sortOrder: 11 },
];
