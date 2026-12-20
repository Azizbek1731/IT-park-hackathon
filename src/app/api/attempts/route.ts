import { z } from "zod";
import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { apiAccount } from "@/lib/auth/access";
import { getExercise } from "@/lib/plan";
import { VERDICT_SCORE } from "@/lib/verdict";

const ManualAttempt = z.object({
  exerciseId: z.string().min(1).max(80),
  verdict: z.enum(["correct", "partial", "missed"]),
});

/** An attempt rated by the family member, used when speech recognition is unavailable. */
export async function POST(request: Request) {
  const account = await apiAccount(["patient"]);
  if (account instanceof Response) return account;
  const patientId = account.patientId!;
  const { t } = await getRequestI18n();
  const parsed = ManualAttempt.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  }
  const { exerciseId, verdict } = parsed.data;
  if (!(await getExercise(exerciseId))) {
    return Response.json({ error: t("Mashq topilmadi.") }, { status: 404 });
  }
  const db = await getDb();
  const [row] = await db
    .insert(attempts)
    .values({
      patientId,
      exerciseId,
      score: VERDICT_SCORE[verdict],
      familyVerdict: verdict,
      sttProvider: "manual",
    })
    .returning({ id: attempts.id });
  return Response.json({ attemptId: row.id });
}
