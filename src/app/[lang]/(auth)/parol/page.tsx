import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotForm } from "@/components/auth/login-form";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Parolni tiklash") };
}

export default async function ResetPage() {
  const { t } = await getI18n();
  return (
    <AuthCard title={t("Parolni tiklash")} description={t("Telegram'ingizga kod yuboramiz, keyin yangi parol qoʻyasiz.")}>
      <ForgotForm />
    </AuthCard>
  );
}
