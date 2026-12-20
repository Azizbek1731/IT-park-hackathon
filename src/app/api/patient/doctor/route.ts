import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { patients, users } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { apiAccount } from "@/lib/auth/access";
import { DEMO_DOCTOR_USER_ID } from "@/lib/auth/demo";

const Choice = z.object({ doctorId: z.uuid().nullable() });

/** The patient chooses the doctor who may see their results, or stops sharing (null). */
export async function PUT(request: Request) {
  const account = await apiAccount(["patient"]);
  if (account instanceof Response) return account;
  const { t } = await getRequestI18n();
  const parsed = Choice.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !account.patientId) return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  if (account.isDemo) {
    return Response.json({ error: t("Demo hisobda vrachni oʻzgartirib boʻlmaydi.") }, { status: 403 });
  }

  const db = await getDb();
  const { doctorId } = parsed.data;
  // Anyone can open the demo doctor's account, so a real patient's data must never go there.
  if (doctorId === DEMO_DOCTOR_USER_ID) return Response.json({ error: t("Vrach topilmadi.") }, { status: 404 });
  if (doctorId) {
    const [doctor] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, doctorId), eq(users.role, "doctor"))).limit(1);
    if (!doctor) return Response.json({ error: t("Vrach topilmadi.") }, { status: 404 });
  }
  await db.update(patients).set({ doctorId }).where(eq(patients.id, account.patientId));
  return Response.json({ ok: true });
}
