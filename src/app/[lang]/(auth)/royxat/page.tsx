import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard, FormSkeleton } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Roʻyxatdan oʻtish") };
}

export default async function SignupPage() {
  const { t } = await getI18n();
  return (
    <AuthCard
      title={t("Roʻyxatdan oʻtish")}
      description={t("Bemor yoki uning yaqini hisob ochadi. Vrachlarni administrator qoʻshadi.")}
    >
      <Suspense fallback={<FormSkeleton rows={6} />}>
        <SignupForm />
      </Suspense>
    </AuthCard>
  );
}
