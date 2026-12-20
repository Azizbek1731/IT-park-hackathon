import { connection } from "next/server";
import { getI18n } from "@/i18n/server";
import { getAccount } from "@/lib/auth/session";

/** The header's name badge. It reads the session, so it renders behind its own <Suspense>. */
export async function AccountBadge() {
  await connection();
  const account = await getAccount();
  if (!account) return null;
  const { t } = await getI18n();
  const role =
    account.role === "doctor"
      ? account.specialty ? t(account.specialty) : t("Vrach")
      : account.role === "admin"
        ? t("Administrator")
        : account.isDemo
          ? t("Demo hisob")
          : t("Bemor hisobi");
  return (
    <div className="flex items-center gap-2.5 sm:border-l sm:border-border sm:pl-3">
      <span className="grid size-9 place-items-center rounded-full bg-grad-violet text-sm font-bold text-white" aria-hidden>
        {account.fullName.trim().charAt(0).toUpperCase() || "?"}
      </span>
      <div className="hidden max-w-[12rem] text-sm leading-tight sm:block">
        <div className="truncate font-semibold">{t(account.fullName)}</div>
        <div className="truncate text-xs text-muted">{role}</div>
      </div>
    </div>
  );
}

export function AccountBadgeSkeleton() {
  return <div className="size-9 animate-pulse rounded-full bg-surface-2 sm:ml-3" aria-hidden />;
}
