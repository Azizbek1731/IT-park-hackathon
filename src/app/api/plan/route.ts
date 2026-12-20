import { inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { exercises, therapyPlans } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { accessiblePatientId, apiAccount } from "@/lib/auth/access";
import { getPlan } from "@/lib/plan";

/** A doctor names the patient (one who chose them); a patient's own plan needs no id. */
async function planPatient(patientId: string | null | undefined) {
  const account = await apiAccount(["patient", "doctor"]);
  if (account instanceof Response) return account;
  const id = await accessiblePatientId(account, patientId);
  if (id) return id;
  const { t } = await getRequestI18n();
  return Response.json({ error: t("Bu bemorning maʼlumotlari sizga ochiq emas.") }, { status: 403 });
}

const Plan = z.object({
  patientId: z.string().min(1).max(80).optional(),
  exerciseIds: z.array(z.string().min(1).max(80)).max(30),
  /** New words or phrases the therapist adds for this patient (practised as "listen and repeat"). */
  newWords: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  prescribedBy: z.string().trim().min(1).max(60),
  note: z.string().trim().max(300).optional(),
});

/** Saves the home-practice list a speech therapist or neurologist prescribes. */
export async function PUT(request: Request) {
  const { t } = await getRequestI18n();
  const parsed = Plan.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  const { exerciseIds, newWords, prescribedBy, note } = parsed.data;
  if (!exerciseIds.length && !newWords.length) {
    return Response.json({ error: t("Kamida bitta mashq tanlang yoki soʻz qoʻshing.") }, { status: 400 });
  }
  const patientId = await planPatient(parsed.data.patientId);
  if (patientId instanceof Response) return patientId;

  const db = await getDb();
  const known = exerciseIds.length
    ? await db.select({ id: exercises.id }).from(exercises).where(inArray(exercises.id, exerciseIds))
    : [];
  const knownIds = new Set(known.map((e) => e.id));
  const kept = exerciseIds.filter((id) => knownIds.has(id));

  // A word the library already has (any case) is reused instead of added twice.
  const library = await db.select({ id: exercises.id, target: exercises.target }).from(exercises);
  const byTarget = new Map(library.map((e) => [e.target.toLocaleLowerCase("uz"), e.id]));
  const reused: string[] = [];
  const fresh: string[] = [];
  for (const word of new Set(newWords)) {
    const id = byTarget.get(word.toLocaleLowerCase("uz"));
    if (id) reused.push(id);
    else fresh.push(word);
  }

  const added: string[] = [];
  if (fresh.length) {
    const [{ maxOrder }] = await db
      .select({ maxOrder: sql<number>`coalesce(max(${exercises.sortOrder}), 0)::int` })
      .from(exercises);
    const rows = fresh.map((word, i) => ({
      id: `custom-${crypto.randomUUID().slice(0, 8)}`,
      kind: "repeat" as const,
      target: word,
      emoji: "🗣️",
      hint: "Logoped qoʻshgan soʻz",
      difficulty: 2,
      sortOrder: maxOrder + 1 + i,
    }));
    await db.insert(exercises).values(rows);
    added.push(...rows.map((r) => r.id));
  }

  const ids = [...new Set([...kept, ...reused, ...added])];
  await db
    .insert(therapyPlans)
    .values({ patientId, exerciseIds: ids, prescribedBy, note: note || null })
    .onConflictDoUpdate({
      target: therapyPlans.patientId,
      set: { exerciseIds: ids, prescribedBy, note: note || null, updatedAt: new Date() },
    });

  return Response.json({ plan: await getPlan(patientId) });
}

/** Back to the default daily set. DELETE /api/plan?patientId=… (the doctor names the patient). */
export async function DELETE(request: Request) {
  const patientId = await planPatient(new URL(request.url).searchParams.get("patientId"));
  if (patientId instanceof Response) return patientId;
  const db = await getDb();
  await db.delete(therapyPlans).where(sql`${therapyPlans.patientId} = ${patientId}`);
  return Response.json({ ok: true });
}
