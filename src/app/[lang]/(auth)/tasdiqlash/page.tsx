import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard, FormSkeleton } from "@/components/auth/auth-card";
import { CodeForm } from "@/components/auth/code-form";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Telegram orqali tasdiqlash") };
}

export default async function VerifyPage() {
  const { t } = await getI18n();
  return (
    <AuthCard title={t("Telegram orqali tasdiqlash")} description={t("Kod Telegram botimizga keladi.")}>
      <Suspense fallback={<FormSkeleton rows={2} />}>
        <CodeForm />
      </Suspense>
    </AuthCard>
  );
}
