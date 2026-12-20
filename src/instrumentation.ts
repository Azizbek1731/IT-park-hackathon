/** Runs once when the server starts: the live site begins to listen to its Telegram bot. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  // Two listeners take each other's messages, so a development server stays silent unless told
  // otherwise (TELEGRAM_POLLING=on, with the token of a separate test bot).
  const live = process.env.NODE_ENV === "production" || process.env.TELEGRAM_POLLING === "on";
  if (!live || !process.env.TELEGRAM_BOT_TOKEN) return;
  const { pollTelegram } = await import("@/lib/telegram/poll");
  void pollTelegram();
}
