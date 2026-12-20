import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/db";
import { authSessions, patients, users, type UserRole } from "@/db/schema";
import { SESSION_COOKIE } from "./cookie";
import { isDemoUser } from "./demo";
import { normalizePhone } from "./phone";
const DAY = 86_400_000;

/** Where each role lands after signing in. */
export const HOME: Record<UserRole, string> = { patient: "/panel", doctor: "/vrach", admin: "/admin" };

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** What the app knows about the signed-in person; never the password hash. */
export type Account = {
  id: string;
  phone: string;
  role: UserRole;
  fullName: string;
  specialty: string | null;
  /** The patient record this account signed up (patients only). */
  patientId: string | null;
  isDemo: boolean;
};

/** Numbers that become admins when they sign up or sign in (ADMIN_PHONES, comma-separated). */
export function isAdminPhone(phone: string): boolean {
  return (process.env.ADMIN_PHONES ?? "").split(",").some((entry) => normalizePhone(entry) === phone);
}

export async function startSession(userId: string, days = 30) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + days * DAY);
  const db = await getDb();
  // Expired sessions are cleared on the way, so the table does not grow forever.
  await db.delete(authSessions).where(lt(authSessions.expiresAt, new Date()));
  await db.insert(authSessions).values({ tokenHash: sha256(token), userId, expiresAt });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(authSessions).where(eq(authSessions.tokenHash, sha256(token)));
  }
  jar.delete(SESSION_COOKIE);
}

/** Signs the account out on every device, e.g. after a new password. */
export async function endAllSessions(userId: string) {
  const db = await getDb();
  await db.delete(authSessions).where(eq(authSessions.userId, userId));
}

/**
 * The signed-in account, or null. It reads the request cookie, so call it in a Route Handler
 * or inside a <Suspense> boundary. Cached per request: several components can ask.
 */
export const getAccount = cache(async (): Promise<Account | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({
      id: users.id,
      phone: users.phone,
      role: users.role,
      fullName: users.fullName,
      specialty: users.specialty,
      patientId: patients.id,
    })
    .from(authSessions)
    .innerJoin(users, eq(users.id, authSessions.userId))
    .leftJoin(patients, eq(patients.ownerId, users.id))
    // The database's clock, so this read stays free of request-time JavaScript values.
    .where(and(eq(authSessions.tokenHash, sha256(token)), gt(authSessions.expiresAt, sql`now()`)))
    .limit(1);
  if (!row) return null;
  return { ...row, patientId: row.patientId ?? null, isDemo: isDemoUser(row.id) };
});
