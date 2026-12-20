import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { apiAccount } from "@/lib/auth/access";

const Review = z.object({
  familyVerdict: z.enum(["correct", "partial", "missed"]),
});

/** The family member confirms or corrects the AI verdict for one attempt. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/attempts/[id]">) {
  const account = await apiAccount(["patient"]);
  if (account instanceof Response) return account;
  const { t } = await getRequestI18n();
  const { id } = await ctx.params;
  const parsed = Review.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !parsed.success) {
    return Response.json({ error: t("Notoʻgʻri soʻrov.") }, { status: 400 });
  }
  const db = await getDb();
  const updated = await db
    .update(attempts)
    .set({ familyVerdict: parsed.data.familyVerdict })
    .where(and(eq(attempts.id, id), eq(attempts.patientId, account.patientId!)))
    .returning({ id: attempts.id });
  if (updated.length === 0) {
    return Response.json({ error: t("Urinish topilmadi.") }, { status: 404 });
  }
  return Response.json({ ok: true });
}
