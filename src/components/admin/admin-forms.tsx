"use client";

import { LoaderCircle, Trash2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Field, FormError, FormNote, PhoneField, postJson } from "@/components/auth/fields";
import { Button, Card, CardHeader } from "@/components/ui";
import { useI18n } from "@/i18n/client";

const SPECIALTIES = ["Nevrolog", "Logoped", "Reabilitolog", "Fizioterapevt"];

/** The admin adds a doctor by phone number; the doctor then signs in with a Telegram code. */
export function AddDoctorForm() {
  const router = useRouter();
  const { t } = useI18n();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [specialty, setSpecialty] = useState(SPECIALTIES[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNote(null);
    const { ok, data } = await postJson("/api/admin/doctors", { fullName, phone, specialty });
    setBusy(false);
    if (!ok) return setError(data.error ?? t("Saqlab boʻlmadi."));
    setNote(t("{name} qoʻshildi. Vrachga ayting: neuroai.com.uz saytida raqamini yozib, «Telegram kodi bilan kirish» ni bossin.", { name: fullName }));
    setFullName("");
    setPhone("");
    router.refresh();
  }

  return (
    <Card className="p-5">
      <CardHeader title={t("Vrach qoʻshish")} subtitle={t("Vrachlar oʻzlari roʻyxatdan oʻtmaydi: ularni shu yerda qoʻshasiz.")} />
      <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={t("Ism va familiya")} required minLength={2} maxLength={80} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <PhoneField value={phone} onChange={setPhone} autoComplete="off" />
        <div>
          <label htmlFor="specialty" className="text-sm font-medium">{t("Mutaxassislik")}</label>
          <select id="specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)}
            className="mt-1 h-12 w-full rounded-lg border border-border bg-surface px-3 text-base outline-none focus:border-primary">
            {SPECIALTIES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </div>
        <p className="self-center text-sm text-muted">{t("Parol kerak emas: vrach kodni Telegram'da oladi.")}</p>
        <div className="flex flex-col gap-3 md:col-span-2">
          <FormError message={error} />
          {note ? <FormNote>{note}</FormNote> : null}
          <Button type="submit" className="self-start" disabled={busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <UserPlus className="size-4" aria-hidden />}
            {t("Vrachni qoʻshish")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function RemoveDoctorButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm(t("{name} oʻchirilsinmi? Uning bemorlari maʼlumotlarini saqlab qoladi va boshqa vrach tanlay oladi.", { name }))) return;
    setBusy(true);
    const response = await fetch(`/api/admin/doctors/${id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      const data = await response?.json().catch(() => null);
      window.alert(data?.error ?? t("Oʻchirib boʻlmadi."));
      return;
    }
    router.refresh();
  }

  return (
    <Button variant="ghost" size="sm" disabled={busy} onClick={remove} aria-label={t("{name}ni oʻchirish", { name })}>
      {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
      {t("Oʻchirish")}
    </Button>
  );
}
