import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { PhoneInput } from "@/lib/auth/inputs";
import { clearWrongPasswords, countWrongPassword, isPasswordBlocked } from "@/lib/auth/limits";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { HOME, isAdminPhone, startSession } from "@/lib/auth/session";

const Login = z.object({ phone: PhoneInput, password: z.string().min(1).max(200) });

/** Compared against when there is no such account, so the answer takes as long as for a wrong password. */
let decoy: Promise<string> | null = null;

export async function POST(request: Request) {
  const { t } = await getRequestI18n();
  const parsed = Login.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: t("Telefon raqami va parolni kiriting.") }, { status: 400 });
  const { phone, password } = parsed.data;
  if (isPasswordBlocked(phone)) {
    return Response.json({ error: t("Parol koʻp marta notoʻgʻri kiritildi. Telegram kodi bilan kiring yoki 15 daqiqadan keyin urinib koʻring.") }, { status: 429 });
  }

  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
  decoy ??= hashPassword("decoy-password");
  const valid = await verifyPassword(password, user?.passwordHash ?? (await decoy));
  if (!user?.passwordHash || !valid) {
    countWrongPassword(phone);
    return Response.json({ error: t("Telefon raqami yoki parol notoʻgʻri.") }, { status: 401 });
  }
  clearWrongPasswords(phone);

  let role = user.role;
  if (role !== "admin" && isAdminPhone(phone)) {
    role = "admin";
    await db.update(users).set({ role }).where(eq(users.id, user.id));
  }
  await startSession(user.id);
  return Response.json({ home: HOME[role] });
}
