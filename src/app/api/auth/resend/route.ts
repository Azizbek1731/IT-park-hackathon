import { eq } from "drizzle-orm";
import { after } from "next/server";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { currentFlow, RESEND_SECONDS } from "@/lib/auth/flows";
import { deliverCode } from "@/lib/telegram/bot";

/** Another code for this browser's flow. Says the same whether or not there is someone to send it to. */
export async function POST() {
  const { t } = await getRequestI18n();
  const flow = (await currentFlow())?.flow;
  if (!flow) return Response.json({ code: "expired", error: t("Vaqt tugadi. Qaytadan boshlang.") }, { status: 400 });

  let telegramId: number | null = null;
  if (flow.purpose === "signup") {
    // Only to a number that passed the bot's check; a taken one has no code to wait for.
    telegramId = flow.codesSent > 0 ? flow.telegramId : null;
  } else if (flow.userId) {
    const db = await getDb();
    const [user] = await db.select({ telegramId: users.telegramId }).from(users).where(eq(users.id, flow.userId)).limit(1);
    telegramId = user?.telegramId ?? null;
  }
  if (telegramId) {
    const chat = telegramId;
    after(() => deliverCode(flow, chat).catch((error: unknown) => console.error("The code was not delivered", error)));
  }
  return Response.json({ ok: true, waitSeconds: RESEND_SECONDS });
}
