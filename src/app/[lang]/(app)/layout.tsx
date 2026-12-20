import { Suspense } from "react";
import { AccountBadge, AccountBadgeSkeleton } from "@/components/app-shell/account-badge";
import { AppShell } from "@/components/app-shell/app-shell";

/** The patient's (and their family's) pages. Signed-out visitors are sent to /kirish by the proxy. */
export default function AppLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppShell
      variant="patient"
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
