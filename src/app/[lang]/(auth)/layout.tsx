import Link from "next/link";
import { BrandLogo } from "@/components/brand";
import { LangSwitcher } from "@/components/lang-switcher";
import { getI18n } from "@/i18n/server";

/** Sign-in, sign-up, code and password pages: one narrow card, no app menu. */
export default async function AuthLayout({ children }: LayoutProps<"/[lang]">) {
  const { t } = await getI18n();
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label={t("NeuroAI bosh sahifa")}>
            <BrandLogo />
          </Link>
          <LangSwitcher />
        </div>
      </header>
      <main className="flex flex-1 justify-center px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-2 sm:pt-8">
        <div className="w-full max-w-lg">{children}</div>
      </main>
    </div>
  );
}
