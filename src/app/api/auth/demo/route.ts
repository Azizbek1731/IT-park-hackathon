import { z } from "zod";
import { getDb } from "@/db";
import { getRequestI18n } from "@/i18n/request";
import { DEMO_DOCTOR_USER_ID, DEMO_PATIENT_USER_ID, isDemoLoginEnabled } from "@/lib/auth/demo";
import { HOME, startSession } from "@/lib/auth/session";

const Demo = z.object({ as: z.enum(["patient", "doctor"]) });

/** The demo buttons: one day signed in as the sample patient's family or as their doctor. */
export async function POST(request: Request) {
  const { t } = await getRequestI18n();
  if (!isDemoLoginEnabled()) return Response.json({ error: t("Demo oʻchirilgan.") }, { status: 404 });
  const parsed = Demo.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });

  await getDb(); // creates the demo accounts on a fresh database
  const doctor = parsed.data.as === "doctor";
  await startSession(doctor ? DEMO_DOCTOR_USER_ID : DEMO_PATIENT_USER_ID, 1);
  return Response.json({ home: doctor ? HOME.doctor : HOME.patient });
}
