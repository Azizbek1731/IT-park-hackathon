import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { patients, type UserRole } from "@/db/schema";
import { getRequestI18n } from "@/i18n/request";
import { getAccount, HOME, type Account } from "./session";

/**
 * For pages, inside their <Suspense> boundary: the signed-in account. Without one the visitor
 * goes to the sign-in page (and back here afterwards); with another role, to that role's home.
 */
export async function requireAccount(roles: UserRole[], back?: string): Promise<Account> {
  const account = await getAccount();
  if (!account) redirect(back ? `/kirish?keyin=${encodeURIComponent(back)}` : "/kirish");
  if (!roles.includes(account.role)) redirect(HOME[account.role]);
  return account;
}

/** For the patient's own pages: the account and the patient record it signed up. */
export async function requirePatient(back: string): Promise<{ account: Account; patientId: string }> {
  const account = await requireAccount(["patient"], back);
  if (!account.patientId) redirect("/kirish");
  return { account, patientId: account.patientId };
}

/** For Route Handlers: the account, or the 401/403 response to send back as it is. */
export async function apiAccount(roles: UserRole[]): Promise<Account | Response> {
  const account = await getAccount();
  const { t } = await getRequestI18n();
  if (!account) return Response.json({ code: "unauthorized", error: t("Avval tizimga kiring.") }, { status: 401 });
  if (!roles.includes(account.role)) {
    return Response.json({ code: "forbidden", error: t("Bu amal sizning hisobingiz uchun emas.") }, { status: 403 });
  }
  return account;
}

/** The patients who chose this doctor, for the doctor's list. */
export async function patientsOfDoctor(doctorId: string) {
  const db = await getDb();
  return db
    .select({ id: patients.id, fullName: patients.fullName, age: patients.age, condition: patients.condition })
    .from(patients)
    .where(eq(patients.doctorId, doctorId))
    .orderBy(asc(patients.fullName));
}

/**
 * Whose data a request may read or change: a patient only their own; a doctor a patient who
 * chose them (the id comes with the request). Null when neither applies.
 */
export async function accessiblePatientId(account: Account, requested?: string | null): Promise<string | null> {
  if (account.role === "patient") return account.patientId;
  if (account.role !== "doctor" || !requested) return null;
  const db = await getDb();
  const [row] = await db
    .select({ id: patients.id })
    .from(patients)
    .where(and(eq(patients.id, requested), eq(patients.doctorId, account.id)))
    .limit(1);
  return row?.id ?? null;
}
