import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { reports } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { accessiblePatientId, apiAccount } from "@/lib/auth/access";

/** The doctor marks a report as read: only a report of a patient who chose them. */
export async function PATCH(_request: Request, ctx: RouteContext<"/api/reports/[id]">) {
  const account = await apiAccount(["doctor"]);
  if (account instanceof Response) return account;
  const { t } = await getRequestI18n();
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  }
  const db = await getDb();
  const [report] = await db.select({ patientId: reports.patientId }).from(reports).where(eq(reports.id, id)).limit(1);
  if (!report || !(await accessiblePatientId(account, report.patientId))) {
    return Response.json({ error: t("Hisobot topilmadi.") }, { status: 404 });
  }
  await db
    .update(reports)
    .set({ readAt: new Date() })
    .where(and(eq(reports.id, id), isNull(reports.readAt)));
  return Response.json({ ok: true });
}
