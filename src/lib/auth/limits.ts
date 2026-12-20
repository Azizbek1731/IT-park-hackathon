import "server-only";

/**
 * Password guessing on one account: after 10 wrong tries its password is not accepted for 15
 * minutes. The Telegram code still works, so nobody can lock the owner out. Kept in memory:
 * the site runs as one process.
 */
const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 10;
const failures = new Map<string, { count: number; until: number }>();

export function isPasswordBlocked(phone: string): boolean {
  const entry = failures.get(phone);
  if (entry && entry.until <= Date.now()) failures.delete(phone);
  return (failures.get(phone)?.count ?? 0) >= MAX_FAILURES;
}

export function countWrongPassword(phone: string) {
  if (failures.size > 5000) for (const [key, entry] of failures) if (entry.until <= Date.now()) failures.delete(key);
  const entry = failures.get(phone);
  if (entry && entry.until > Date.now()) entry.count += 1;
  else failures.set(phone, { count: 1, until: Date.now() + WINDOW_MS });
}

export const clearWrongPasswords = (phone: string) => failures.delete(phone);
