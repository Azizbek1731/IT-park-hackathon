import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { authFlows, type AuthFlow } from "@/db/schema";
import { sha256 } from "./session";

/**
 * "A code from Telegram" (see authFlows in the schema). The browser that begins a flow keeps a
 * secret in a cookie; the link to the bot carries another value derived from it. Finishing takes
 * the cookie and the code, so neither the link nor the code is enough on its own.
 */
const FLOW_COOKIE = "neuroai_flow";
const FLOW_MS = 30 * 60_000;
const CODE_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
export const RESEND_SECONDS = 60;
/** Codes one Telegram account gets within an hour, whoever asks for them. */
const MAX_CODES_PER_HOUR = 6;
const HOUR_MS = 60 * 60_000;

/** The ?start= value: Telegram allows up to 64 of A–Z a–z 0–9 _ -. */
const startTokenOf = (secret: string) => createHash("sha256").update(`start:${secret}`).digest("base64url").slice(0, 32);

export async function beginFlow(
  values: Pick<typeof authFlows.$inferInsert, "purpose" | "lang" | "signup" | "userId" | "phone">,
): Promise<AuthFlow> {
  const secret = randomBytes(32).toString("base64url");
  const db = await getDb();
  // Kept for an hour, not only until they expire: the limit of codes per hour counts them.
  await db.delete(authFlows).where(lt(authFlows.createdAt, new Date(Date.now() - HOUR_MS)));
  const [flow] = await db
    .insert(authFlows)
    .values({
      ...values,
      browserHash: sha256(secret),
      startHash: sha256(startTokenOf(secret)),
      expiresAt: new Date(Date.now() + FLOW_MS),
    })
    .returning();
  (await cookies()).set(FLOW_COOKIE, secret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: FLOW_MS / 1000,
  });
  return flow;
}

/** The flow this browser began, and the value that continues it in the bot. */
export async function currentFlow(): Promise<{ flow: AuthFlow; startToken: string } | null> {
  const secret = (await cookies()).get(FLOW_COOKIE)?.value;
  if (!secret) return null;
  const db = await getDb();
  const [flow] = await db
    .select()
    .from(authFlows)
    .where(and(eq(authFlows.browserHash, sha256(secret)), gt(authFlows.expiresAt, new Date())))
    .limit(1);
  return flow ? { flow, startToken: startTokenOf(secret) } : null;
}

/** Ends a flow. False when another request finished it first, so a code works only once. */
export async function claimFlow(flow: AuthFlow): Promise<boolean> {
  const db = await getDb();
  const claimed = await db.delete(authFlows).where(eq(authFlows.id, flow.id)).returning({ id: authFlows.id });
  if (claimed.length) (await cookies()).delete(FLOW_COOKIE);
  return claimed.length > 0;
}

/** The flow a ?start= link belongs to. */
export async function flowByStartToken(token: string): Promise<AuthFlow | undefined> {
  const db = await getDb();
  const [flow] = await db
    .select()
    .from(authFlows)
    .where(and(eq(authFlows.startHash, sha256(token)), gt(authFlows.expiresAt, new Date())))
    .limit(1);
  return flow;
}

/** The newest flow this Telegram account opened, for the phone number it shares next. */
export async function latestFlowOf(telegramId: number): Promise<AuthFlow | undefined> {
  const db = await getDb();
  const [flow] = await db
    .select()
    .from(authFlows)
    .where(and(eq(authFlows.telegramId, telegramId), gt(authFlows.expiresAt, new Date())))
    .orderBy(desc(authFlows.createdAt))
    .limit(1);
  return flow;
}

export async function updateFlow(
  flow: AuthFlow,
  values: Partial<Pick<AuthFlow, "telegramId" | "userId" | "phone" | "codeMessageId">>,
): Promise<AuthFlow> {
  const db = await getDb();
  const [updated] = await db.update(authFlows).set(values).where(eq(authFlows.id, flow.id)).returning();
  return updated ?? flow;
}

/**
 * The flow now signs in `userId`. A code sent before went to someone else's Telegram, so it dies
 * in the same statement: otherwise its receiver could enter the account of whoever confirms a number here.
 */
export async function moveFlow(flow: AuthFlow, values: { userId: string; phone: string }): Promise<AuthFlow> {
  const db = await getDb();
  const [moved] = await db
    .update(authFlows)
    .set({ ...values, codeHash: null, codeSentAt: null })
    .where(eq(authFlows.id, flow.id))
    .returning();
  return moved ?? flow;
}

const hashCode = (flowId: string, code: string) => sha256(`${flowId}:${code}`);

/** A new 6-digit code for this flow. "wait": one was sent less than a minute ago. "limit": too many this hour. */
export async function issueCode(flow: AuthFlow, telegramId: number): Promise<{ code: string } | "wait" | "limit"> {
  const db = await getDb();
  const now = new Date();
  const [{ recent }] = await db
    .select({ recent: sql<number>`coalesce(sum(${authFlows.codesSent}), 0)::int` })
    .from(authFlows)
    .where(and(eq(authFlows.telegramId, telegramId), gt(authFlows.createdAt, new Date(now.getTime() - HOUR_MS))));
  if (recent >= MAX_CODES_PER_HOUR) return "limit";

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const minuteAgo = new Date(now.getTime() - RESEND_SECONDS * 1000);
  // One statement checks and writes, so two taps at once cannot send two codes.
  const issued = await db
    .update(authFlows)
    .set({ telegramId, codeHash: hashCode(flow.id, code), codeSentAt: now, codesSent: sql`${authFlows.codesSent} + 1`, attempts: 0 })
    .where(and(eq(authFlows.id, flow.id), or(isNull(authFlows.codeSentAt), lt(authFlows.codeSentAt, minuteAgo))))
    .returning({ id: authFlows.id });
  return issued.length ? { code } : "wait";
}

/** A code Telegram did not accept for delivery: gone, so asking again needs no waiting. */
export async function dropCode(flow: AuthFlow) {
  const db = await getDb();
  await db.update(authFlows).set({ codeHash: null, codeSentAt: null }).where(eq(authFlows.id, flow.id));
}

/**
 * ok: the right code. wrong: try again. expired: too old or too many tries. Without any code
 * sent it also says "wrong": the site must not reveal whether a number has an account.
 */
export async function checkCode(flow: AuthFlow, code: string): Promise<"ok" | "wrong" | "expired"> {
  const db = await getDb();
  // Counted before comparing, in one statement: many guesses at once cannot slip past the limit.
  const [tried] = await db
    .update(authFlows)
    .set({ attempts: sql`${authFlows.attempts} + 1` })
    .where(and(eq(authFlows.id, flow.id), lt(authFlows.attempts, MAX_ATTEMPTS)))
    .returning();
  if (!tried) return "expired";
  if (tried.codeSentAt && tried.codeSentAt.getTime() + CODE_MS < Date.now()) return "expired";
  const given = Buffer.from(hashCode(flow.id, code));
  const expected = Buffer.from(tried.codeHash ?? "");
  if (given.length === expected.length && timingSafeEqual(given, expected)) return "ok";
  return tried.attempts >= MAX_ATTEMPTS ? "expired" : "wrong";
}
