import { BicepsFlexed, Check, Footprints, Hand } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BodySession } from "@/components/body/body-session";
import { PageHeader } from "@/components/ui";
import type { BodyPart } from "@/db/schema";
import { getI18n } from "@/i18n/server";
import { requirePatient } from "@/lib/auth/access";
import { BODY_PARTS } from "@/lib/body/exercises";
import { getBodyOverview } from "@/lib/body/queries";
import { cn } from "@/lib/cn";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Tana mashqlari") };
}

const ICON: Record<BodyPart, typeof Hand> = { arm: BicepsFlexed, hand: Hand, leg: Footprints };

/** Which parts are already trained today: one short session each. */
async function Today() {
  await connection();
  const { patientId } = await requirePatient("/tana");
  const { t } = await getI18n();
  const { doneToday } = await getBodyOverview(patientId);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold">{t("Bugun: {done}/{total}", { done: doneToday.size, total: BODY_PARTS.length })}</span>
      {BODY_PARTS.map(({ id, title }) => {
        const done = doneToday.has(id);
        const Icon = done ? Check : ICON[id];
        return (
          <span key={id} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium", done ? "bg-good-soft text-good" : "bg-surface-2 text-muted")}>
            <Icon className="size-4" aria-hidden /> {t(title)}
          </span>
        );
      })}
    </div>
  );
}

export default async function BodyPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <PageHeader
        title={t("Tana mashqlari")}
        description={t("Qoʻl, panja va oyoq uchun. Kamera har tomonning harakat burchagini alohida oʻlchaydi, ovoz boshqaradi, natija vrachga yuboriladi.")}
      />
      <Suspense fallback={<div className="h-7 w-64 animate-pulse rounded-full bg-surface-2" />}><Today /></Suspense>
      <BodySession />
    </div>
  );
}
