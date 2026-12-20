/**
 * Sets the public texts of the Telegram bot that sends the sign-in codes: its description, the
 * line in its profile and the /start command. Run it once for a new bot: npm run bot:setup
 * (TELEGRAM_BOT_TOKEN in .env.local). The messages themselves are answered by the live site.
 */
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const { botUsername, callTelegram } = await import("@/lib/telegram/api");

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

for (const { language_code, start, short, long } of TEXTS) {
  await callTelegram("setMyCommands", { commands: [{ command: "start", description: start }], language_code });
  await callTelegram("setMyShortDescription", { short_description: short, language_code });
  await callTelegram("setMyDescription", { description: long, language_code });
}
console.log(`@${await botUsername()}: the texts are set`);
