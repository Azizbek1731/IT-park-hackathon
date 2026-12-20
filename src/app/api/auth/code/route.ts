import { eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { beginFlow } from "@/lib/auth/flows";
import { PhoneInput } from "@/lib/auth/inputs";
import { isBotConfigured } from "@/lib/telegram/api";
import { deliverCode } from "@/lib/telegram/bot";

const Ask = z.object({ phone: PhoneInput, purpose: z.enum(["login", "reset"]) });

/**
 * A Telegram code instead of the password, or for a new password. The answer is the same, and as
 * fast, for a number without an account: this site must not reveal who has had a stroke.
 */
export async function POST(request: Request) {
  const { lang, t } = await getRequestI18n();
  const parsed = Ask.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: t("Telefon raqamini toʻgʻri kiriting, masalan 90 123 45 67.") }, { status: 400 });
  if (!isBotConfigured()) return Response.json({ error: t("Telegram bot hali ulanmagan. Birozdan keyin urinib koʻring.") }, { status: 503 });

  const { phone, purpose } = parsed.data;
  const db = await getDb();
  const [user] = await db.select({ id: users.id, telegramId: users.telegramId }).from(users).where(eq(users.phone, phone)).limit(1);
  const flow = await beginFlow({ purpose, lang, phone, userId: user?.id ?? null });
  const telegramId = user?.telegramId;
  if (telegramId) {
    after(() => deliverCode(flow, telegramId).catch((error: unknown) => console.error("The code was not delivered", error)));
  }
  return Response.json({ ok: true });
}
