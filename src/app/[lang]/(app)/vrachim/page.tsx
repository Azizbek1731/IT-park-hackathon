import { asc, eq } from "drizzle-orm";
import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { DoctorChooser } from "@/components/patient/doctor-chooser";
import { PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { patients, users } from "@/db/schema";
import { getI18n } from "@/i18n/server";
import { requirePatient } from "@/lib/auth/access";
import { DEMO_DOCTOR_USER_ID } from "@/lib/auth/demo";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Mening vrachim") };
}

async function Doctors() {
  await connection();
  const { account, patientId } = await requirePatient("/vrachim");
  const db = await getDb();
  const [[patient], doctors] = await Promise.all([
    db.select({ doctorId: patients.doctorId }).from(patients).where(eq(patients.id, patientId)).limit(1),
    db
      .select({ id: users.id, fullName: users.fullName, specialty: users.specialty })
      .from(users)
      .where(eq(users.role, "doctor"))
      .orderBy(asc(users.fullName)),
  ]);
  // Anyone can open the demo doctor's account: only the demo patient may be linked to it.
  const list = account.isDemo ? doctors : doctors.filter((d) => d.id !== DEMO_DOCTOR_USER_ID);
  return <DoctorChooser doctors={list} current={patient?.doctorId ?? null} locked={account.isDemo} />;
}

export default async function MyDoctorPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("Mening vrachim")}
        description={t("Mashq natijalari va hisobotlarni koʻradigan vrachni tanlang. Tanlamasangiz, maʼlumotlaringizni hech bir vrach koʻrmaydi.")}
      />
      <p className="flex gap-3 rounded-xl border border-border bg-surface p-4 text-sm text-muted">
        <ShieldCheck className="size-5 shrink-0 text-good" aria-hidden />
        {t("Tanlangan vrach natijalar, hisobotlar va urinishlar jurnalini koʻradi hamda uydagi mashqlar rejasini tuzadi. Istalgan payt bekor qilishingiz mumkin.")}
      </p>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-surface-2" aria-busy />}>
        <Doctors />
      </Suspense>
    </div>
  );
}
