"use client";

import { LoaderCircle, LogIn, Send, Stethoscope, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import { normalizePhone } from "@/lib/auth/phone";
import { Field, FormError, goTo, PhoneField, postJson, safeNext, withNext } from "./fields";

/** The phone number with a password, or without one: a code in Telegram. */
export function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("keyin"));
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"password" | "code" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const offline = t("Ulanib boʻlmadi. Internetni tekshirib, qayta urinib koʻring.");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy("password");
    setError(null);
    const { ok, data } = await postJson("/api/auth/login", { phone, password });
    if (ok && data.home) return goTo(next ?? data.home);
    setError(data.error ?? offline);
    setBusy(null);
  }

  async function askCode() {
    if (!normalizePhone(phone)) return setError(t("Avval telefon raqamingizni yozing, masalan 90 123 45 67."));
    setBusy("code");
    setError(null);
    const { ok, data } = await postJson("/api/auth/code", { phone, purpose: "login" });
    if (ok) return router.push(withNext("/tasdiqlash", next));
    setError(data.error ?? offline);
    setBusy(null);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PhoneField value={phone} onChange={setPhone} autoComplete="username" />
      <Field label={t("Parol")} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={busy !== null}>
        {busy === "password" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <LogIn className="size-5" aria-hidden />}
        {t("Kirish")}
      </Button>
      <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        {t("yoki parolsiz")}
        <span className="h-px flex-1 bg-border" />
      </div>
      <Button type="button" size="lg" variant="secondary" disabled={busy !== null} onClick={askCode}>
        {busy === "code" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Send className="size-5 text-[#229ed9]" aria-hidden />}
        {t("Telegram kodi bilan kirish")}
      </Button>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-2 text-sm">
        <Link href="/parol" className="font-medium text-primary hover:underline">{t("Parolni unutdingizmi?")}</Link>
        <Link href={withNext("/royxat", next)} className="font-medium text-primary hover:underline">{t("Roʻyxatdan oʻtish")}</Link>
      </div>
    </form>
  );
}

/** "Parolni unutdingizmi?": the code from Telegram opens the form for a new password. */
export function ForgotForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { ok, data } = await postJson("/api/auth/code", { phone, purpose: "reset" });
    if (ok) return router.push("/tasdiqlash");
    setError(data.error ?? t("Ulanib boʻlmadi. Internetni tekshirib, qayta urinib koʻring."));
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PhoneField value={phone} onChange={setPhone} autoComplete="username" />
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}
        {t("Telegram'ga kod yuborish")}
      </Button>
      <Link href="/kirish" className="text-center text-sm font-medium text-primary hover:underline">{t("Kirish sahifasiga qaytish")}</Link>
    </form>
  );
}

/** Opens the sample patient's family account or their doctor's account, without a password. */
export function DemoButtons() {
  const { t } = useI18n();
  const [busy, setBusy] = useState<"patient" | "doctor" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open(as: "patient" | "doctor") {
    setBusy(as);
    setError(null);
    const { ok, data } = await postJson("/api/auth/demo", { as });
    if (ok && data.home) return goTo(data.home);
    setError(data.error ?? t("Ulanib boʻlmadi. Internetni tekshirib, qayta urinib koʻring."));
    setBusy(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Button type="button" variant="secondary" size="lg" disabled={busy !== null} onClick={() => open("patient")}>
          {busy === "patient" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <UserRound className="size-5" aria-hidden />}
          {t("Demo: bemor")}
        </Button>
        <Button type="button" variant="secondary" size="lg" disabled={busy !== null} onClick={() => open("doctor")}>
          {busy === "doctor" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Stethoscope className="size-5" aria-hidden />}
          {t("Demo: vrach")}
        </Button>
      </div>
      <FormError message={error} />
    </div>
  );
}
