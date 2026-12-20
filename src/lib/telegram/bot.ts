import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { users, type AuthFlow, type AuthPurpose, type User } from "@/db/schema";
import { isLang, type Lang } from "@/i18n/config";
import type { T } from "@/i18n/format";
import { translator } from "@/i18n/translate";
import { dropCode, flowByStartToken, issueCode, latestFlowOf, moveFlow, updateFlow } from "@/lib/auth/flows";
import { formatPhone } from "@/lib/auth/phone";
import { isAdminPhone } from "@/lib/auth/session";
import { callTelegram, SITE_URL } from "./api";

/**
 * The bot (@neuroaiuz_bot) confirms a phone number and sends the code for the site.
 * 1. The site's button opens it with /start <token>: it asks for the number with one button.
 * 2. Telegram vouches that a shared contact is the sender's own number; the bot sends the code.
 * 3. The code is typed in the browser that began (see lib/auth/flows.ts).
 * Accounts already linked get their code without steps 1 and 2.
 */
type Sender = { id: number; is_bot: boolean; first_name: string; last_name?: string; language_code?: string };
type Message = {
  from?: Sender;
  chat: { id: number; type: string };
  text?: string;
  contact?: { phone_number: string; user_id?: number };
};
export type Update = { update_id: number; message?: Message };

const html = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const say = (chatId: number, text: string, replyMarkup?: object) =>
  callTelegram<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    reply_markup: replyMarkup,
  });

const siteButton = (text: string, path = "") => ({ inline_keyboard: [[{ text, url: `${SITE_URL}${path}` }]] });

/** The site's language when the chat came from there, else the language of their Telegram. */
const langOf = (from: Sender, flow?: AuthFlow): Lang => {
  if (flow && isLang(flow.lang)) return flow.lang;
  const app = from.language_code?.slice(0, 2);
  return app === "ru" || app === "en" ? app : "uz";
};

const askForNumber = (chatId: number, t: T, intro: string) =>
  say(chatId, `${intro}\n\n${t("Telefon raqamingizni tasdiqlang: pastdagi tugmani bosing.")} 👇`, {
    keyboard: [[{ text: `📱 ${t("Raqamimni yuborish")}`, request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  });

const CODE_TITLE: Record<AuthPurpose, string> = {
  signup: "Roʻyxatdan oʻtish kodi",
  login: "Kirish kodi",
  reset: "Yangi parol uchun kod",
};

/**
 * Sends a new code for the flow to this Telegram account. Throws when Telegram does not accept
 * the message (the person blocked the bot); the code is then dropped.
 */
export async function deliverCode(flow: AuthFlow, telegramId: number): Promise<"sent" | "wait" | "limit"> {
  const issued = await issueCode(flow, telegramId);
  if (typeof issued === "string") return issued;
  const t = translator(isLang(flow.lang) ? flow.lang : "uz");
  const lines = [
    `🔐 <b>${t(CODE_TITLE[flow.purpose])}</b>`,
    "",
    `<code>${issued.code}</code>`,
    "",
    t("Saytga qaytib, shu kodni kiriting. Kod 10 daqiqa amal qiladi."),
    `⚠️ ${t("Kodni hech kimga aytmang: NeuroAI xodimlari uni hech qachon soʻramaydi.")}`,
  ];
  if (flow.purpose !== "signup") lines.push(t("Kodni siz soʻramagan boʻlsangiz, bu xabarga eʼtibor bermang."));
  try {
    const sent = await say(telegramId, lines.join("\n"), {
      inline_keyboard: [[{ text: `📋 ${t("Koddan nusxa olish")}`, copy_text: { text: issued.code } }]],
    });
    await updateFlow(flow, { codeMessageId: sent.message_id });
    return "sent";
  } catch (error) {
    await dropCode(flow);
    throw error;
  }
}

/** After the code was used on the site: its message turns into a confirmation. */
export async function confirmInChat(flow: AuthFlow, name: string) {
  if (!flow.telegramId || !flow.codeMessageId) return;
  const t = translator(isLang(flow.lang) ? flow.lang : "uz");
  const more: Record<AuthPurpose, string> = {
    signup: t("Hisobingiz tayyor. Keyingi safar telefon raqamingiz va parolingiz yoki shu yerga keladigan kod bilan kirasiz."),
    login: t("Saytga kirdingiz."),
    reset: t("Parolingiz yangilandi, boshqa qurilmalardagi sessiyalar yopildi."),
  };
  await callTelegram("editMessageText", {
    chat_id: flow.telegramId,
    message_id: flow.codeMessageId,
    text: `✅ <b>${html(t("Xush kelibsiz, {name}!", { name }))}</b>\n\n${more[flow.purpose]}`,
    parse_mode: "HTML",
  });
}

async function findUser(where: { telegramId: number } | { phone: string }): Promise<User | undefined> {
  const db = await getDb();
  const condition = "phone" in where ? eq(users.phone, where.phone) : eq(users.telegramId, where.telegramId);
  const [user] = await db.select().from(users).where(condition).limit(1);
  return user;
}

/** The number is proven theirs, so codes for its account go to this Telegram from now on. */
async function linkTelegram(user: User, telegramId: number) {
  if (user.telegramId === telegramId) return;
  const db = await getDb();
  // They had another number before: one Telegram account belongs to one account here.
  await db.update(users).set({ telegramId: null }).where(and(eq(users.telegramId, telegramId), ne(users.id, user.id)));
  await db.update(users).set({ telegramId }).where(eq(users.id, user.id));
}

async function createAdmin(phone: string, from: Sender): Promise<User | undefined> {
  const db = await getDb();
  const fullName = [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 80);
  const [user] = await db.insert(users).values({ phone, role: "admin", fullName }).onConflictDoNothing().returning();
  return user ?? findUser({ phone });
}

async function sendOrExplain(flow: AuthFlow, telegramId: number, t: T) {
  const result = await deliverCode(flow, telegramId);
  if (result === "wait") await say(telegramId, t("Kod hozirgina yuborildi: yuqoridagi xabarga qarang."));
  if (result === "limit") await say(telegramId, t("Juda koʻp kod soʻraldi. Bir soatdan keyin qayta urinib koʻring."));
}

const sayHasAccount = (chatId: number, t: T, phone: string) =>
  say(
    chatId,
    `${t("{phone} raqami bilan hisob allaqachon bor.", { phone: formatPhone(phone) })}\n\n${t("Saytda parol yoki Telegram kodi bilan kiring.")}`,
    siteButton(`➡️ ${t("Kirish")}`, "/kirish"),
  );

/** /start <token>: opened from the site. */
async function onStartLink(from: Sender, token: string) {
  const flow = await flowByStartToken(token);
  const t = translator(langOf(from, flow));
  // A sign-up whose code already went to one Telegram account stays with it.
  if (!flow || (flow.purpose === "signup" && flow.codesSent > 0 && flow.telegramId !== from.id)) {
    await say(from.id, t("Bu havola eskirgan. Saytga qaytib, qaytadan boshlang."), siteButton(`🌐 ${t("Saytni ochish")}`, "/kirish"));
    return;
  }
  const known = await findUser({ telegramId: from.id });
  if (flow.purpose === "signup" && known) {
    await updateFlow(flow, { telegramId: from.id, phone: known.phone }); // the site says so too
    return void (await sayHasAccount(from.id, t, known.phone));
  }
  const opened = await updateFlow(flow, { telegramId: from.id });
  if (flow.purpose !== "signup" && known && known.id === flow.userId) return void (await sendOrExplain(opened, from.id, t));
  await askForNumber(from.id, t, `👋 <b>${html(t("Assalomu alaykum, {name}!", { name: from.first_name }))}</b>`);
}

/** The shared contact. Telegram fills user_id for the sender's own number; a forwarded card is refused. */
async function onContact(from: Sender, contact: NonNullable<Message["contact"]>) {
  const flow = await latestFlowOf(from.id);
  const t = translator(langOf(from, flow));
  if (contact.user_id !== from.id) return void (await askForNumber(from.id, t, t("Bu boshqa odamning raqami.")));

  const phone = `+${contact.phone_number.replace(/\D/g, "")}`;
  await say(from.id, `✅ ${t("Raqamingiz tasdiqlandi: {phone}", { phone: formatPhone(phone) })}`, { remove_keyboard: true });
  let user = await findUser({ phone });
  // The administrator (ADMIN_PHONES) needs no sign-up form: signing in once is enough.
  if (!user && isAdminPhone(phone) && flow && flow.purpose !== "signup") user = await createAdmin(phone, from);
  const sameChat = user?.telegramId === from.id;
  if (user) await linkTelegram(user, from.id);

  if (flow?.purpose === "signup") {
    const named = await updateFlow(flow, { phone });
    if (user) await sayHasAccount(from.id, t, phone);
    else await sendOrExplain(named, from.id, t);
    return;
  }
  if (!user) {
    await say(
      from.id,
      t("Bu raqam bilan hisob topilmadi. Avval saytda roʻyxatdan oʻting."),
      siteButton(`📝 ${t("Roʻyxatdan oʻtish")}`, "/royxat"),
    );
    return;
  }
  if (flow) {
    // Also when another number was typed on the site: the one Telegram confirmed is the right one.
    const own = flow.userId === user.id && sameChat ? flow : await moveFlow(flow, { phone, userId: user.id });
    return void (await sendOrExplain(own, from.id, t));
  }
  await say(
    from.id,
    t("Hisobingiz shu Telegram bilan ulandi. Saytda «Telegram kodi bilan kirish» ni bossangiz, kod shu yerga keladi."),
    siteButton(`➡️ ${t("Kirish")}`, "/kirish"),
  );
}

export async function handleUpdate(update: Update) {
  const message = update.message;
  const from = message?.from;
  if (!message || !from || from.is_bot || message.chat.type !== "private") return;
  if (message.contact) return onContact(from, message.contact);
  const start = message.text?.match(/^\/start(?:\s+([\w-]{1,64}))?\s*$/);
  if (start?.[1]) return onStartLink(from, start[1]);
  const t = translator(langOf(from));
  const greeting = start ? `👋 <b>${html(t("Assalomu alaykum, {name}!", { name: from.first_name }))}</b>\n\n` : "";
  await say(
    from.id,
    `${greeting}${t("Bu bot NeuroAI saytiga kirish kodlarini yuboradi. NeuroAI insultdan keyin nutq va harakatni uyda tiklashga yordam beradi.")}\n\n${t("Boshlash uchun saytni oching.")}`,
    siteButton("🌐 neuroai.com.uz"),
  );
}
