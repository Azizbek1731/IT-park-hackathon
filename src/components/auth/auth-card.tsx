import type { ReactNode } from "react";
import { Card } from "@/components/ui";

/** The card every sign-in page sits in. */
export function AuthCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-8">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {description ? <p className="mt-1.5 text-sm text-muted">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </Card>
  );
}

export function FormSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-[4.5rem] animate-pulse rounded-lg bg-surface-2" />
      ))}
      <div className="h-12 animate-pulse rounded-xl bg-surface-2" />
    </div>
  );
}
