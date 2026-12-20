import { createHash } from "node:crypto";

/** Telegram Bot API. TELEGRAM_API_BASE is only set to use another Bot API server (tests do). */
const API_BASE = process.env.TELEGRAM_API_BASE || "https://api.telegram.org";

/** Where the bot's buttons lead. Telegram accepts only public https addresses in them. */
export const SITE_URL = process.env.SITE_URL || "https://neuroai.com.uz";

export const isBotConfigured = () => Boolean(process.env.TELEGRAM_BOT_TOKEN);

/** Never carries the request's address: it contains the bot token. */
export class TelegramError extends Error {
  constructor(method: string, description: string, readonly code = 0) {
    super(`Telegram ${method}: ${description}`);
  }
}

export async function callTelegram<T>(method: string, payload: object = {}, timeoutMs = 10_000): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new TelegramError(method, "TELEGRAM_BOT_TOKEN is not set");
  const response = await fetch(`${API_BASE}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((error: unknown) => {
    throw new TelegramError(method, error instanceof Error ? error.name : "no connection");
  });
  const data = (await response.json().catch(() => null)) as { ok: boolean; result: T; description?: string } | null;
  if (!data?.ok) throw new TelegramError(method, data?.description ?? "unreadable answer", response.status);
  return data.result;
}

let username: Promise<string> | null = null;

/** The bot's @name for t.me links, asked from Telegram once. */
export function botUsername(): Promise<string> {
  username ??= callTelegram<{ username: string }>("getMe")
    .then((me) => me.username)
    .catch((error: unknown) => {
      username = null;
      throw error;
    });
  return username;
}

/**
 * Telegram repeats this value in a header of every webhook call, so nobody else can speak for
 * it. Derived from the bot token: scripts/telegram-bot.mts and the server agree without another setting.
 */
export const webhookSecret = () =>
  createHash("sha256").update(`webhook:${process.env.TELEGRAM_BOT_TOKEN ?? ""}`).digest("hex");
