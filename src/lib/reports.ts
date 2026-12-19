import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { reports } from "@/db/schema";
import type { Lang } from "@/i18n/config";
import { translator } from "@/i18n/translate";
import { getBodySessions } from "@/lib/body/queries";
import { bodyReportTitle, ruleBasedBodyReport } from "@/lib/body/report";
import { getFaceSessions } from "@/lib/face/queries";
import { reportTitle, ruleBasedDoctorReport } from "@/lib/face/report";
import { getPatient, tashkentDayKey } from "@/lib/queries";

/**
 * The doctor's inbox: facial and body sessions together. Template reports are
 * stored in the language they were written in; for another language they are
 * rebuilt from their session. AI-written reports stay as written.
 */
export async function getReports(patientId: string, limit = 20, lang: Lang = "uz") {
  const db = await getDb();
  const rows = await db.select().from(reports).where(eq(reports.patientId, patientId)).orderBy(desc(reports.createdAt)).limit(limit);
  if (lang === "uz" || !rows.some((r) => r.faceSessionId || r.bodySessionId)) return rows;

  const t = translator(lang);
  const [faces, bodies, patient] = await Promise.all([getFaceSessions(patientId, 60), getBodySessions(patientId, 60), getPatient(patientId)]);
  const patientName = t((patient?.fullName ?? "Bemor").replace(" (namuna bemor)", ""));

  return rows.map((r) => {
    const face = faces.find((s) => s.id === r.faceSessionId);
    const body = bodies.find((s) => s.id === r.bodySessionId);
    if (!face && !body) return r;
    const title = face ? reportTitle(face, lang) : bodyReportTitle(body!, lang);
    // AI-written text stays in the language it was written in; only its title follows the UI.
    if (r.author !== "rules") return { ...r, title };
    const text = face
      ? ruleBasedDoctorReport({
          ...face,
          patientName,
          previousSymmetry: null,
          sessionsToday: faces.filter((x) => tashkentDayKey(x.createdAt) === tashkentDayKey(face.createdAt) && x.createdAt <= face.createdAt).length,
        }, lang)
      : ruleBasedBodyReport({ ...body!, patientName }, lang);
    return { ...r, title, body: r.isSample ? `${t("Namuna maʼlumot.")} ${text}` : text };
  });
}
