import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { apiAccount } from "@/lib/auth/access";
import { DEMO_DOCTOR_USER_ID } from "@/lib/auth/demo";

/** The admin removes a doctor. Their patients keep all their data and can choose another doctor. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/doctors/[id]">) {
  const account = await apiAccount(["admin"]);
  if (account instanceof Response) return account;
  const { t } = await getRequestI18n();
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  if (id === DEMO_DOCTOR_USER_ID) return Response.json({ error: t("Demo vrachni oʻchirib boʻlmaydi.") }, { status: 400 });

  const db = await getDb();
  const removed = await db
    .delete(users)
    .where(and(eq(users.id, id), eq(users.role, "doctor")))
    .returning({ id: users.id });
  if (!removed.length) return Response.json({ error: t("Vrach topilmadi.") }, { status: 404 });
  return Response.json({ ok: true });
}
