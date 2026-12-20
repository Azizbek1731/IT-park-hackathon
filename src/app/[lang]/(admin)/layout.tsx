import { Suspense } from "react";
import { AccountBadge, AccountBadgeSkeleton } from "@/components/app-shell/account-badge";
import { AppShell } from "@/components/app-shell/app-shell";

/** The administrator's pages: doctors and the list of accounts. */
export default function AdminLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppShell
      variant="admin"
      account={
        <Suspense fallback={<AccountBadgeSkeleton />}>
          <AccountBadge />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
