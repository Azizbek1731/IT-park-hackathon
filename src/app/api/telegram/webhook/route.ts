import { timingSafeEqual } from "node:crypto";
import { isBotConfigured, webhookSecret } from "@/lib/telegram/api";
import { handleUpdate, type Update } from "@/lib/telegram/bot";

/** Telegram delivers the bot's messages here (registered by scripts/telegram-bot.mts). */
export async function POST(request: Request) {
  const given = Buffer.from(request.headers.get("x-telegram-bot-api-secret-token") ?? "");
  const expected = Buffer.from(webhookSecret());
  if (!isBotConfigured() || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response(null, { status: 403 });
  }
  const update = (await request.json().catch(() => null)) as Update | null;
  try {
    if (update) await handleUpdate(update);
  } catch (error) {
    // Still 200: Telegram would repeat the same message for hours, and the person can tap again.
    console.error("Telegram update failed", error);
  }
  return Response.json({ ok: true });
}
