import { eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { patients, users, type AuthFlow, type User } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { checkCode, claimFlow, currentFlow } from "@/lib/auth/flows";
import { CodeInput, PasswordInput } from "@/lib/auth/inputs";
import { clearWrongPasswords } from "@/lib/auth/limits";
import { hashPassword } from "@/lib/auth/password";
import { endAllSessions, HOME, isAdminPhone, startSession } from "@/lib/auth/session";
import { confirmInChat } from "@/lib/telegram/bot";

const Verify = z.object({ code: CodeInput, /** reset only */ password: PasswordInput.optional() });

/** The account of a finished sign-up; undefined when the number got an account in the meantime. */
async function createAccount(flow: AuthFlow): Promise<User | undefined> {
  const { signup, phone, telegramId } = flow;
  if (!signup || !phone || !telegramId) return undefined;
  const db = await getDb();
  const role = isAdminPhone(phone) ? "admin" : "patient";
  const [user] = await db
    .insert(users)
    .values({ phone, telegramId, role, fullName: signup.fullName, passwordHash: signup.passwordHash })
    .onConflictDoNothing()
    .returning();
  if (user && role === "patient") {
    try {
      await db.insert(patients).values({ id: crypto.randomUUID(), ownerId: user.id, ...signup.patient });
    } catch (error) {
      // Never leave an account without its patient: the person can simply sign up again.
      await db.delete(users).where(eq(users.id, user.id));
      throw error;
    }
  }
  return user;
}

/** The code from Telegram, typed in the browser that began: creates the account, signs in, or sets the password. */
export async function POST(request: Request) {
  const { t } = await getRequestI18n();
  const expired = () =>
    Response.json({ code: "expired", error: t("Kod eskirgan yoki koʻp marta notoʻgʻri kiritilgan. Yangi kod soʻrang.") }, { status: 400 });

  const parsed = Verify.safeParse(await request.json().catch(() => null));
  const flow = (await currentFlow())?.flow;
  if (!flow) return Response.json({ code: "restart", error: t("Vaqt tugadi. Qaytadan boshlang.") }, { status: 400 });
  if (!parsed.success || (flow.purpose === "reset" && !parsed.data.password)) {
    return Response.json({ code: "input", error: t("Kod 6 ta raqam, parol kamida 8 ta belgi boʻlsin.") }, { status: 400 });
  }

  const result = await checkCode(flow, parsed.data.code);
  if (result === "expired") return expired();
  if (result === "wrong") return Response.json({ code: "wrong", error: t("Kod notoʻgʻri. Telegram'dagi kodni qayta tekshiring.") }, { status: 400 });
  if (!(await claimFlow(flow))) return expired();

  const db = await getDb();
  let user: User | undefined;
  if (flow.purpose === "signup") {
    user = await createAccount(flow);
    if (!user) return Response.json({ code: "taken", error: t("Bu raqam bilan hisob allaqachon bor. Kirish sahifasidan kiring.") }, { status: 409 });
  } else if (flow.userId) {
    const changes = {
      // Their number may have been added to ADMIN_PHONES after they signed up.
      ...(flow.phone && isAdminPhone(flow.phone) ? { role: "admin" as const } : {}),
      ...(flow.purpose === "reset" ? { passwordHash: await hashPassword(parsed.data.password!) } : {}),
    };
    if (flow.purpose === "reset") await endAllSessions(flow.userId);
    [user] = Object.keys(changes).length
      ? await db.update(users).set(changes).where(eq(users.id, flow.userId)).returning()
      : await db.select().from(users).where(eq(users.id, flow.userId)).limit(1);
  }
  if (!user) return expired();

  clearWrongPasswords(user.phone);
  await startSession(user.id);
  const name = user.fullName;
  after(() => confirmInChat(flow, name).catch((error: unknown) => console.error("The chat message was not updated", error)));
  return Response.json({ home: HOME[user.role] });
}
