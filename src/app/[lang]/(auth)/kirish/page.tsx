import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard, FormSkeleton } from "@/components/auth/auth-card";
import { DemoButtons, LoginForm } from "@/components/auth/login-form";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Kirish") };
}

export default async function LoginPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <AuthCard title={t("Kirish")} description={t("Bemor, uning oilasi va vrachlar uchun.")}>
        <Suspense fallback={<FormSkeleton rows={2} />}>
          <LoginForm />
        </Suspense>
      </AuthCard>
      <section id="demo" className="rounded-xl border border-dashed border-border p-5 sm:p-6">
        <h2 className="font-semibold">{t("Roʻyxatdan oʻtmasdan koʻring")}</h2>
        <p className="mt-1 text-sm text-muted">
          {t("Namuna bemor (12 kunlik mashq tarixi bilan) yoki uning vrachi sifatida kiring. Demo maʼlumotlarni hamma koʻradi: shaxsiy maʼlumot kiritmang.")}
        </p>
        <div className="mt-4">
          <DemoButtons />
        </div>
      </section>
    </div>
  );
}
