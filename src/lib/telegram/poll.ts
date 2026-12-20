import "server-only";
import { callTelegram } from "./api";
import { handleUpdate, type Update } from "./bot";

/**
 * The site asks Telegram for the bot's messages and holds the connection until there are some.
 * A webhook would not work: connections from Telegram to servers in Uzbekistan are filtered on
 * the way (getWebhookInfo says "Connection timed out"), while ours to Telegram go through.
 */
const WAIT_SECONDS = 50;

const chats = new Map<number, Promise<void>>();

/** One person's messages in their order, different people side by side. */
function enqueue(update: Update) {
  const chat = update.message?.chat.id ?? 0;
  const turn = (chats.get(chat) ?? Promise.resolve())
    .then(() => handleUpdate(update))
    .catch((error: unknown) => console.error("A message to the bot was not answered", error))
    .finally(() => {
      if (chats.get(chat) === turn) chats.delete(chat);
    });
  chats.set(chat, turn);
}

/** Never ends. Started once by src/instrumentation.ts. */
export async function pollTelegram() {
  let webhookGone = false;
  let offset = 0;
  for (let failures = 0; ; ) {
    try {
      if (!webhookGone) await callTelegram("deleteWebhook"); // with one set, Telegram refuses getUpdates
      webhookGone = true;
      const updates = await callTelegram<Update[]>(
        "getUpdates",
        { offset, timeout: WAIT_SECONDS, allowed_updates: ["message"] },
        (WAIT_SECONDS + 10) * 1000,
      );
      failures = 0;
      for (const update of updates) {
        offset = update.update_id + 1;
        enqueue(update);
      }
    } catch (error) {
      failures += 1;
      // One failure is a short break in the network, or the previous process after a deploy (409).
      if (failures === 3 || failures % 100 === 0) console.error("Telegram does not answer the bot", error);
      await new Promise((resolve) => setTimeout(resolve, Math.min(30_000, 500 * 2 ** failures)));
    }
  }
}
