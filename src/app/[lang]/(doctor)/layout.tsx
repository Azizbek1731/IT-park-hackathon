import { Suspense } from "react";
import { AccountBadge, AccountBadgeSkeleton } from "@/components/app-shell/account-badge";
import { AppShell } from "@/components/app-shell/app-shell";

/** The doctor's pages: only the patients who chose this doctor. */
export default function DoctorLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppShell
      variant="doctor"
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
