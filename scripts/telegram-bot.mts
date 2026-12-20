/**
 * The Telegram bot that sends the sign-in codes (src/lib/telegram/bot.ts). Token: TELEGRAM_BOT_TOKEN in .env.local.
 *
 *   npm run bot:setup    connect the bot to the live site and set its texts (once, or after a new token)
 *   npm run bot:status   which bot it is, where it is connected, the last delivery error
 *   npm run bot:dev      try it against a local `npm run dev`; PORT when it is not 3000
 */
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const { botUsername, callTelegram, SITE_URL, webhookSecret } = await import("@/lib/telegram/api");

type Webhook = { url: string; pending_update_count: number; last_error_date?: number; last_error_message?: string };
const PATH = "/api/telegram/webhook";
const ONLY_MESSAGES = ["message"];

/** language_code "" is everybody whose Telegram is neither Russian nor English. */
const TEXTS = [
  {
    language_code: "",
    start: "Boshlash",
    short: "NeuroAI saytiga kirish kodlari. Insultdan keyin uyda tiklanish: neuroai.com.uz",
    long: "NeuroAI saytiga kirish kodlari shu yerga keladi.\n\nNeuroAI insultdan keyin nutq va harakatni uyda tiklashga yordam beradi: neuroai.com.uz\n\nBoshlash uchun «START» ni bosing.",
  },
  {
    language_code: "ru",
    start: "Начать",
    short: "Коды для входа на сайт NeuroAI. Восстановление дома после инсульта: neuroai.com.uz",
    long: "Сюда приходят коды для входа на сайт NeuroAI.\n\nNeuroAI помогает дома восстанавливать речь и движения после инсульта: neuroai.com.uz\n\nЧтобы начать, нажмите «START».",
  },
  {
    language_code: "en",
    start: "Start",
    short: "Sign-in codes for the NeuroAI site. Recovery at home after a stroke: neuroai.com.uz",
    long: "Sign-in codes for the NeuroAI site arrive here.\n\nNeuroAI helps people recover speech and movement at home after a stroke: neuroai.com.uz\n\nTap “START” to begin.",
  },
];

async function setup() {
  await callTelegram("setWebhook", {
    url: SITE_URL + PATH,
    secret_token: webhookSecret(),
    allowed_updates: ONLY_MESSAGES,
    drop_pending_updates: true,
  });
  for (const { language_code, start, short, long } of TEXTS) {
    await callTelegram("setMyCommands", { commands: [{ command: "start", description: start }], language_code });
    await callTelegram("setMyShortDescription", { short_description: short, language_code });
    await callTelegram("setMyDescription", { description: long, language_code });
  }
  await status();
}

async function status() {
  const hook = await callTelegram<Webhook>("getWebhookInfo");
  console.log(`@${await botUsername()} → ${hook.url || "not connected"}; waiting messages: ${hook.pending_update_count}`);
  if (hook.last_error_message) console.log(`Last error (${new Date(hook.last_error_date! * 1000).toISOString()}): ${hook.last_error_message}`);
}

/** Fetches the messages itself and hands them to the local site, as Telegram would. */
async function dev() {
  const hook = await callTelegram<Webhook>("getWebhookInfo");
  if (hook.url) {
    console.error(`This bot serves ${hook.url}. Put the token of a separate test bot in .env.local instead.`);
    process.exit(1);
  }
  const target = `http://localhost:${process.env.PORT || 3000}${PATH}`;
  console.log(`@${await botUsername()} → ${target} (Ctrl+C to stop)`);
  for (let offset = 0; ; ) {
    const updates = await callTelegram<{ update_id: number }[]>("getUpdates", { offset, timeout: 25, allowed_updates: ONLY_MESSAGES }, 35_000).catch(
      (error: Error) => (console.error(error.message), new Promise<[]>((resolve) => setTimeout(resolve, 3000, []))),
    );
    for (const update of updates) {
      offset = update.update_id + 1;
      const response = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": webhookSecret() },
        body: JSON.stringify(update),
      }).catch(() => null);
      console.log(`update ${update.update_id}: ${response?.status ?? "the local site does not answer"}`);
    }
  }
}

const run = { setup, status, dev }[process.argv[2] ?? ""];
if (!run) console.error("Usage: npm run bot:setup | bot:status | bot:dev");
else await run();
