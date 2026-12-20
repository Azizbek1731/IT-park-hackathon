"use client";

import { LoaderCircle, Send, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { Field, FormError, postJson, safeNext, withNext } from "./fields";

type Who = "relative" | "self";

export function SignupForm() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("keyin"));
  // After a stroke with aphasia the family usually signs up, so that is the default.
  const [who, setWho] = useState<Who>("relative");
  const [patientName, setPatientName] = useState("");
  const [caregiverName, setCaregiverName] = useState("");
  const [caregiverRelation, setCaregiverRelation] = useState("");
  const [age, setAge] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== repeat) return setError(t("Parollar bir xil emas."));
    setBusy(true);
    setError(null);
    const { ok, data } = await postJson("/api/auth/register", {
      who,
      patientName,
      caregiverName: who === "relative" ? caregiverName : undefined,
      caregiverRelation: who === "relative" ? caregiverRelation : undefined,
      age: age ? Number(age) : null,
      password,
      consent,
    });
    if (ok) return router.push(withNext("/tasdiqlash", next));
    setError(data.error ?? t("Ulanib boʻlmadi. Internetni tekshirib, qayta urinib koʻring."));
    setBusy(false);
  }

  const choice = (value: Who, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={who === value}
      onClick={() => setWho(value)}
      className={cn(
        "h-11 flex-1 rounded-lg border px-3 text-sm font-semibold transition-colors",
        who === value ? "border-primary bg-primary-soft text-primary" : "border-border text-muted hover:text-text",
      )}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <div className="text-sm font-medium" id="who-label">{t("Kim roʻyxatdan oʻtyapti?")}</div>
        <div role="radiogroup" aria-labelledby="who-label" className="mt-1 flex gap-2">
          {choice("relative", t("Bemorning yaqini"))}
          {choice("self", t("Bemorning oʻzi"))}
        </div>
      </div>
      <Field label={t("Bemorning ismi va familiyasi")} autoComplete={who === "self" ? "name" : "off"} required minLength={2} maxLength={80}
        value={patientName} onChange={(e) => setPatientName(e.target.value)} />
      {who === "relative" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("Sizning ismingiz")} autoComplete="name" required minLength={2} maxLength={80}
            value={caregiverName} onChange={(e) => setCaregiverName(e.target.value)} />
          <Field label={t("Bemorga kimingiz boʻladi?")} placeholder={t("masalan: qizi")} maxLength={40}
            value={caregiverRelation} onChange={(e) => setCaregiverRelation(e.target.value)} />
        </div>
      ) : null}
      <Field label={t("Bemorning yoshi (ixtiyoriy)")} type="number" inputMode="numeric" min={1} max={120}
        value={age} onChange={(e) => setAge(e.target.value)} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t("Parol")} type="password" autoComplete="new-password" required minLength={8} maxLength={200}
          hint={t("Kamida 8 ta belgi.")} value={password} onChange={(e) => setPassword(e.target.value)} />
        <Field label={t("Parolni takrorlang")} type="password" autoComplete="new-password" required minLength={8} maxLength={200}
          value={repeat} onChange={(e) => setRepeat(e.target.value)} />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" />
        <span>
          {t("Mashq natijalari hisobimda saqlanishiga, ovoz yozuvlari esa baholash uchun AI xizmatlariga (OpenAI, Google) yuborilishiga roziman. Vrachni tanlasam, natijalarni u ham koʻradi.")}
        </span>
      </label>
      <FormError message={error} />
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <UserPlus className="size-5" aria-hidden />}
        {t("Davom etish")}
      </Button>
      <p className="flex items-start justify-center gap-2 text-center text-xs text-muted">
        <Send className="mt-0.5 size-3.5 shrink-0 text-[#229ed9]" aria-hidden />
        {t("Keyingi qadamda telefon raqamingizni Telegram botimiz tasdiqlaydi.")}
      </p>
      <p className="text-center text-sm text-muted">
        {t("Hisobingiz bormi?")}{" "}
        <Link href={withNext("/kirish", next)} className="font-medium text-primary hover:underline">
          {t("Kirish")}
        </Link>
      </p>
    </form>
  );
}
