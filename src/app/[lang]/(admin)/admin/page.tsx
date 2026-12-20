import { asc, count, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AddDoctorForm, RemoveDoctorButton } from "@/components/admin/admin-forms";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { patients, users } from "@/db/schema";
import { getI18n } from "@/i18n/server";
import { requireAccount } from "@/lib/auth/access";
import { isDemoUser } from "@/lib/auth/demo";
import { formatPhone } from "@/lib/auth/phone";
import { formatDateTime } from "@/lib/format";
import { isBotConfigured } from "@/lib/telegram/api";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Admin panel") };
}

async function AdminData() {
  await connection();
  await requireAccount(["admin"], "/admin");
  const { t } = await getI18n();
  const db = await getDb();
  const doctor = alias(users, "doctor");
  const [doctors, accounts] = await Promise.all([
    db
      .select({ id: users.id, fullName: users.fullName, phone: users.phone, telegramId: users.telegramId, specialty: users.specialty, patients: count(patients.id) })
      .from(users)
      .leftJoin(patients, eq(patients.doctorId, users.id))
      .where(eq(users.role, "doctor"))
      .groupBy(users.id)
      .orderBy(asc(users.fullName)),
    db
      .select({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        createdAt: users.createdAt,
        patientName: patients.fullName,
        doctorName: doctor.fullName,
      })
      .from(users)
      .leftJoin(patients, eq(patients.ownerId, users.id))
      .leftJoin(doctor, eq(doctor.id, patients.doctorId))
      .where(eq(users.role, "patient"))
      .orderBy(desc(users.createdAt))
      .limit(200),
  ]);

  return (
    <div className="flex flex-col gap-6">
      {!isBotConfigured() ? (
        <p className="rounded-lg bg-warn-soft p-3 text-sm text-warn">
          {t("Telegram bot ulanmagan (TELEGRAM_BOT_TOKEN): hech kim kod ola olmaydi.")}
        </p>
      ) : null}

      <AddDoctorForm />

      <Card className="p-5">
        <CardHeader title={t("Vrachlar")} subtitle={t("{n} ta", { n: doctors.length })} />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted">
              <tr><th className="py-2 pr-3">{t("Vrach")}</th><th className="py-2 pr-3">{t("Telefon")}</th><th className="py-2 pr-3">{t("Bemorlar")}</th><th className="py-2" /></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {doctors.map((d) => (
                <tr key={d.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium">{t(d.fullName)}</div>
                    <div className="text-xs text-muted">{d.specialty ? t(d.specialty) : "—"}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    {isDemoUser(d.id) ? (
                      <Badge tone="warn">{t("Demo")}</Badge>
                    ) : (
                      <>
                        <div className="tabular-nums">{formatPhone(d.phone)}</div>
                        <div className={d.telegramId ? "text-xs text-good" : "text-xs text-warn"}>
                          {d.telegramId ? t("Telegram ulangan") : t("hali kirmagan")}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">{d.patients}</td>
                  <td className="py-2.5 text-right">{isDemoUser(d.id) ? null : <RemoveDoctorButton id={d.id} name={d.fullName} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5">
        <CardHeader title={t("Bemor hisoblari")} subtitle={t("Oxirgi roʻyxatdan oʻtganlar, {n} ta", { n: accounts.length })} />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted">
              <tr><th className="py-2 pr-3">{t("Bemor")}</th><th className="py-2 pr-3">{t("Hisob egasi")}</th><th className="py-2 pr-3">{t("Vrach")}</th><th className="py-2">{t("Roʻyxatdan oʻtgan")}</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-3 font-medium">{a.patientName ? t(a.patientName) : "—"}</td>
                  <td className="py-2.5 pr-3">
                    <div>{t(a.fullName)}</div>
                    <div className="text-xs text-muted">
                      {isDemoUser(a.id) ? t("Demo") : formatPhone(a.phone)}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">{a.doctorName ? t(a.doctorName) : <span className="text-muted">{t("tanlanmagan")}</span>}</td>
                  <td className="py-2.5 text-muted">{formatDateTime(a.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default async function AdminPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("Admin panel")} description={t("Vrachlarni qoʻshing va roʻyxatdan oʻtgan hisoblarni koʻring.")} />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-surface-2" aria-busy />}>
        <AdminData />
      </Suspense>
    </div>
  );
}
