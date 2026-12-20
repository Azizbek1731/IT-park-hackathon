"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { formatPhone, normalizePhone } from "@/lib/auth/phone";
import { cn } from "@/lib/cn";

type FieldProps = ComponentProps<"input"> & { label: string; hint?: string; /** Shown inside the input, before the text. */ prefix?: string };

/** A labelled input sized for phones: 16 px text, so iOS does not zoom in on focus. */
export function Field({ label, hint, prefix, className, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative mt-1">
        {prefix ? (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted" aria-hidden>
            {prefix}
          </span>
        ) : null}
        <input
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...props}
          className={cn(
            "h-12 w-full rounded-lg border border-border bg-surface px-3 text-base outline-none focus:border-primary",
            prefix && "pl-[3.75rem]",
          )}
        />
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** "90 123 45 67" with +998 already there; a number of another country is typed with its own +. */
export function PhoneField({ value, onChange, ...props }: Omit<FieldProps, "value" | "onChange" | "label"> & { value: string; onChange: (value: string) => void }) {
  const { t } = useI18n();
  const tidy = () => {
    const phone = normalizePhone(value);
    if (phone) onChange(formatPhone(phone).replace(/^\+998 /, ""));
  };
  return (
    <Field label={t("Telefon raqami")} type="tel" inputMode="tel" maxLength={24} placeholder="90 123 45 67" required
      prefix={value.trim().startsWith("+") ? undefined : "+998"} value={value}
      onChange={(e) => onChange(e.target.value)} onBlur={tidy} {...props} />
  );
}

export function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm text-bad">
      {message}
    </p>
  ) : null;
}

export function FormNote({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-lg bg-good-soft p-3 text-sm text-good">
      {children}
    </p>
  );
}

type Reply = { error?: string; code?: string; home?: string; waitSeconds?: number };

/** POSTs JSON to one of our endpoints; a dropped connection comes back as status 0. */
export async function postJson(url: string, body: unknown = {}): Promise<{ ok: boolean; status: number; data: Reply }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) return { ok: false, status: 0, data: {} };
  const data = ((await response.json().catch(() => null)) ?? {}) as Reply;
  return { ok: response.ok, status: response.status, data };
}

/** Only a page path of this site: never another site, the API, or a protocol-relative URL. */
export function safeNext(next: string | null): string | null {
  return next && /^\/(?![/\\]|api\/)/.test(next) ? next : null;
}

/** The same page with ?keyin=, so the visitor still ends up where they were going. */
export const withNext = (path: string, next: string | null) => (next ? `${path}?keyin=${encodeURIComponent(next)}` : path);

/** A full page load, so every server-rendered part sees the new session cookie. */
export function goTo(path: string) {
  window.location.assign(path);
}
