import { callTelegram } from "@/lib/telegram/api";

/**
 * Optional delivery of the demo patient's doctor reports to one Telegram chat. Active only when
 * both TELEGRAM_BOT_TOKEN and TELEGRAM_DOCTOR_CHAT_ID are set; otherwise reports stay in the
 * in-app doctor inbox only.
 */
export async function sendTelegram(text: string): Promise<boolean> {
  const chatId = process.env.TELEGRAM_DOCTOR_CHAT_ID;
  if (!process.env.TELEGRAM_BOT_TOKEN || !chatId) return false;
  try {
    await callTelegram("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true } }, 8_000);
    return true;
  } catch (error) {
    console.error("Telegram delivery failed", error);
    return false;
  }
}
