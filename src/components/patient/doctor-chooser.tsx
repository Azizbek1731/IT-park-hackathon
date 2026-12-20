"use client";

import { Check, LoaderCircle, Stethoscope, Unlink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";

type Doctor = { id: string; fullName: string; specialty: string | null };

/** The patient picks the one doctor who may see their results, or stops sharing. */
export function DoctorChooser({ doctors, current, locked }: { doctors: Doctor[]; current: string | null; locked: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(doctorId: string | null) {
    setBusy(doctorId ?? "none");
    setError(null);
    const response = await fetch("/api/patient/doctor", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doctorId }),
    }).catch(() => null);
    const data = await response?.json().catch(() => null);
    setBusy(null);
    if (!response?.ok) return setError(data?.error ?? t("Saqlab boʻlmadi."));
    router.refresh();
  }

  if (!doctors.length) {
    return (
      <Card className="p-6 text-sm text-muted">
        {t("Hozircha roʻyxatda vrach yoʻq. Administrator vrach qoʻshgach, shu yerda tanlaysiz.")}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {locked ? (
        <p className="rounded-lg bg-warn-soft p-3 text-sm text-warn">{t("Demo hisobda vrachni oʻzgartirib boʻlmaydi.")}</p>
      ) : null}
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {doctors.map((d) => {
          const chosen = d.id === current;
          return (
            <li key={d.id}>
              <Card className={cn("flex items-center gap-4 p-5", chosen && "border-primary ring-1 ring-primary")}>
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
                  <Stethoscope className="size-6" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{t(d.fullName)}</div>
                  {d.specialty ? <div className="text-sm text-muted">{t(d.specialty)}</div> : null}
                </div>
                {chosen ? (
                  <Badge tone="good"><Check className="size-3.5" aria-hidden /> {t("Tanlangan")}</Badge>
                ) : (
                  <Button variant="secondary" disabled={locked || busy !== null} onClick={() => choose(d.id)}>
                    {busy === d.id ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
                    {t("Tanlash")}
                  </Button>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
      {current && !locked ? (
        <Button variant="ghost" className="self-start" disabled={busy !== null} onClick={() => choose(null)}>
          {busy === "none" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Unlink className="size-4" aria-hidden />}
          {t("Vrach bilan bogʻlanishni bekor qilish")}
        </Button>
      ) : null}
      {error ? <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm text-bad">{error}</p> : null}
    </div>
  );
}
