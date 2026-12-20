import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { currentFlow, RESEND_SECONDS } from "@/lib/auth/flows";
import { botUsername } from "@/lib/telegram/api";

/**
 * Where this browser's flow stands, for the code page. A sign-up is followed step by step:
 * open (the bot), number (share it), code (type it), taken (the number has an account).
 * Signing in always says "code": anything more would reveal whether the number has an account.
 */
export async function GET() {
  const current = await currentFlow();
  if (!current) return Response.json({ step: "none" }, { headers: { "Cache-Control": "no-store" } });
  const { flow, startToken } = current;

  let step = "code";
  if (flow.purpose === "signup" && !flow.codeSentAt) {
    step = flow.telegramId ? "number" : "open";
    if (flow.phone) {
      const db = await getDb();
      const [user] = await db.select({ id: users.id }).from(users).where(eq(users.phone, flow.phone)).limit(1);
      if (user) step = "taken";
    }
  }
  const bot = await botUsername().catch(() => null);
  const since = flow.purpose === "signup" ? flow.codeSentAt : flow.createdAt;
  return Response.json(
    {
      step,
      purpose: flow.purpose,
      bot,
      link: bot ? `https://t.me/${bot}?start=${startToken}` : null,
      waitSeconds: since ? Math.max(0, RESEND_SECONDS - Math.floor((Date.now() - since.getTime()) / 1000)) : 0,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
