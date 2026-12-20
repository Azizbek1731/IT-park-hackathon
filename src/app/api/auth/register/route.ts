import { z } from "zod";
import { getRequestI18n } from "@/i18n/request";
import { beginFlow } from "@/lib/auth/flows";
import { NameInput, PasswordInput } from "@/lib/auth/inputs";
import { hashPassword } from "@/lib/auth/password";
import { isBotConfigured } from "@/lib/telegram/api";

const SignUp = z
  .object({
    /** self: the patient signs up; relative: a family member signs up for them. */
    who: z.enum(["self", "relative"]),
    patientName: NameInput,
    caregiverName: NameInput.optional(),
    caregiverRelation: z.string().trim().max(40).optional(),
    age: z.number().int().min(1).max(120).nullable().optional(),
    password: PasswordInput,
    /** Results and voice recordings are stored and sent to the AI services: the family must agree. */
    consent: z.literal(true),
  })
  .refine((input) => input.who === "self" || input.caregiverName);

/**
 * Keeps the form until Telegram confirms the phone number; /api/auth/verify then creates the
 * account. The number is not asked here: the bot gets the right one with a single tap.
 */
export async function POST(request: Request) {
  const { lang, t } = await getRequestI18n();
  const parsed = SignUp.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: t("Maʼlumotlarni tekshiring.") }, { status: 400 });
  if (!isBotConfigured()) return Response.json({ error: t("Telegram bot hali ulanmagan. Birozdan keyin urinib koʻring.") }, { status: 503 });

  const { who, patientName, caregiverName, caregiverRelation, age, password } = parsed.data;
  const relative = who === "relative";
  await beginFlow({
    purpose: "signup",
    lang,
    signup: {
      fullName: relative ? caregiverName! : patientName,
      passwordHash: await hashPassword(password),
      patient: {
        fullName: patientName,
        age: age ?? null,
        caregiverName: relative ? caregiverName! : null,
        caregiverRelation: relative ? caregiverRelation || null : null,
      },
    },
  });
  return Response.json({ ok: true });
}
