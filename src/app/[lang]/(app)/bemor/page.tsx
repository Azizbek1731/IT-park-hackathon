import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ExerciseSession } from "@/components/patient/exercise-session";
import { PageHeader } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { requirePatient } from "@/lib/auth/access";
import { localizeExercise } from "@/lib/exercise-i18n";
import { getTodaySet } from "@/lib/plan";
import { getSttProvider } from "@/lib/speech/stt";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Mashqlar") };
}

/** Today's set: the list the therapist prescribed, or the default set without a plan. */
async function TodaySession() {
  await connection();
  const { patientId } = await requirePatient("/bemor");
  const { lang, t } = await getI18n();
  const today = await getTodaySet(patientId);
  const { plan } = today;
  const exercises = today.exercises.map((e) => localizeExercise(e, lang));
  return (
    <>
      {plan ? (
        <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary-soft px-4 py-3 text-sm">
          <ClipboardList className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <span>
            <b>{t(plan.prescribedBy)}</b> {t("tavsiya qilgan roʻyxat · {n} ta mashq", { n: exercises.length })}
            {plan.note ? <span className="block text-muted">{plan.note}</span> : null}
          </span>
        </div>
      ) : null}
      <ExerciseSession key={exercises.map((e) => e.id).join()} exercises={exercises} sttReady={getSttProvider() !== null} />
    </>
  );
}

export default async function PatientPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("Bugungi mashgʻulot")}
        description={t("Tinglang, ayting, natijani koʻring. Shoshilmang: har bir soʻz uchun vaqt yetarli.")}
      />
      <Suspense fallback={<div className="h-[32rem] animate-pulse rounded-xl bg-surface-2" aria-busy />}>
        <TodaySession />
      </Suspense>
    </div>
  );
}
