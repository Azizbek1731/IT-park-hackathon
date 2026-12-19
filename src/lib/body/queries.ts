import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { bodySessions } from "@/db/schema";
import { tashkentDayKey } from "@/lib/queries";
import { BODY_EXERCISES } from "./exercises";
import type { Side } from "./measure";
import { weakerBodySide } from "./scoring";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const known = (v: number | null): v is number => v !== null;

export async function getBodySessions(patientId: string, days = 14) {
  const db = await getDb();
  return db
    .select()
    .from(bodySessions)
    .where(and(eq(bodySessions.patientId, patientId), gte(bodySessions.createdAt, daysAgo(days))))
    .orderBy(desc(bodySessions.createdAt));
}

/**
 * Arm, hand and leg picture for the patient page, the doctor panel and the
 * report: which parts were trained today, symmetry per day, and the range of
 * each side this week against the week before.
 */
export async function getBodyOverview(patientId: string) {
  const sessions = await getBodySessions(patientId, 14);
  const dayKeys = Array.from({ length: 14 }, (_, i) => tashkentDayKey(daysAgo(13 - i)));
  const onDay = (day: string) => sessions.filter((s) => tashkentDayKey(s.createdAt) === day);
  const days = dayKeys.map((day) => ({ day, value: mean(onDay(day).map((s) => s.symmetry).filter(known)), count: onDay(day).length }));

  const weekStart = dayKeys[7];
  const week = sessions.filter((s) => tashkentDayKey(s.createdAt) >= weekStart);
  const before = sessions.filter((s) => tashkentDayKey(s.createdAt) < weekStart);
  const perExercise = BODY_EXERCISES.map((ex) => {
    const rows = (list: typeof sessions) => list.flatMap((s) => s.results.filter((r) => r.exerciseId === ex.id));
    const now = rows(week), then = rows(before);
    const side = (s: Side) => {
      const range = mean(now.map((r) => r[s].range)), earlier = mean(then.map((r) => r[s].range));
      return { range, change: range !== null && earlier !== null ? range - earlier : null };
    };
    return {
      ...ex,
      left: side("left"),
      right: side("right"),
      symmetry: mean(now.map((r) => r.symmetry).filter(known)),
      score: mean(now.map((r) => r.score)),
    };
  });

  return {
    sessions,
    doneToday: new Set(onDay(dayKeys[13]).map((s) => s.part)),
    days,
    activeDays7: days.slice(-7).filter((d) => d.count > 0).length,
    symmetry7: mean(week.map((s) => s.symmetry).filter(known)),
    symmetryPrev7: mean(before.map((s) => s.symmetry).filter(known)),
    weaker: weakerBodySide(week.flatMap((s) => s.results)),
    latest: sessions[0] ?? null,
    perExercise,
    hasSample: sessions.some((s) => s.isSample),
  };
}

export type BodyOverview = Awaited<ReturnType<typeof getBodyOverview>>;
