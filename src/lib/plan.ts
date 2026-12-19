import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { exercises, therapyPlans, type Exercise } from "@/db/schema";

/** Without a therapist's plan the patient practises the first exercises of the library. */
const DEFAULT_SET_SIZE = 8;

export type TherapyPlan = {
  exercises: Exercise[];
  prescribedBy: string;
  note: string | null;
  updatedAt: Date;
};

export async function getAllExercises(): Promise<Exercise[]> {
  const db = await getDb();
  return db.select().from(exercises).orderBy(asc(exercises.sortOrder));
}

export async function getExercise(id: string): Promise<Exercise | undefined> {
  const db = await getDb();
  const [row] = await db.select().from(exercises).where(eq(exercises.id, id)).limit(1);
  return row;
}

export async function getPlan(patientId: string): Promise<TherapyPlan | null> {
  const db = await getDb();
  const [plan] = await db.select().from(therapyPlans).where(eq(therapyPlans.patientId, patientId)).limit(1);
  if (!plan) return null;
  const byId = new Map((await getAllExercises()).map((e) => [e.id, e]));
  return {
    // In the order the therapist chose; exercises removed since are skipped.
    exercises: plan.exerciseIds.map((id) => byId.get(id)).filter((e): e is Exercise => Boolean(e)),
    prescribedBy: plan.prescribedBy,
    note: plan.note,
    updatedAt: plan.updatedAt,
  };
}

/** What the patient practises today: the therapist's plan, else the default set. */
export async function getTodaySet(patientId: string): Promise<{ exercises: Exercise[]; plan: TherapyPlan | null }> {
  const plan = await getPlan(patientId);
  if (plan && plan.exercises.length) return { exercises: plan.exercises, plan };
  return { exercises: (await getAllExercises()).slice(0, DEFAULT_SET_SIZE), plan: null };
}
