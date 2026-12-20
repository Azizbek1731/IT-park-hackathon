import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { apiAccount } from "@/lib/auth/access";
import { NameInput, PhoneInput } from "@/lib/auth/inputs";

const NewDoctor = z.object({ fullName: NameInput, phone: PhoneInput, specialty: z.string().trim().min(2).max(60) });

/**
 * The admin adds a doctor; doctors cannot sign up themselves. No password is made up or passed
 * on: the doctor signs in with a Telegram code, which proves the number is theirs.
 */
export async function POST(request: Request) {
  const account = await apiAccount(["admin"]);
  if (account instanceof Response) return account;
  const { t } = await getRequestI18n();
  const parsed = NewDoctor.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: t("Ism, mutaxassislik va telefon raqamini toʻgʻri kiriting, masalan 90 123 45 67.") }, { status: 400 });
  }
  const db = await getDb();
  const [doctor] = await db.insert(users).values({ ...parsed.data, role: "doctor" }).onConflictDoNothing().returning({ id: users.id });
  if (!doctor) return Response.json({ error: t("Bu raqam bilan hisob allaqachon bor.") }, { status: 409 });
  return Response.json({ id: doctor.id });
}
