import { z } from "zod";
import { PASSWORD_MIN_LENGTH } from "./password";
import { normalizePhone } from "./phone";

/** Shared request fields of the sign-in, sign-up and admin endpoints. */
export const PhoneInput = z
  .string()
  .max(40)
  .transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (!phone) ctx.addIssue({ code: "custom", message: "not a phone number" });
    return phone ?? z.NEVER;
  });
export const PasswordInput = z.string().min(PASSWORD_MIN_LENGTH).max(200);
export const CodeInput = z.string().trim().regex(/^\d{6}$/);
export const NameInput = z.string().trim().min(2).max(80);
