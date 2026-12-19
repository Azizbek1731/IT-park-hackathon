"use client";

import { Printer } from "lucide-react";
import { useI18n } from "@/i18n/client";

/** The browser's print dialog saves the page as PDF ("Save as PDF" / "PDF sifatida saqlash"). */
export function PrintButton() {
  const { t } = useI18n();
  return (
    <button type="button" onClick={() => window.print()}
      className="inline-flex h-11 items-center gap-2 rounded-lg bg-grad-brand px-5 font-semibold text-white print:hidden">
      <Printer className="size-4" aria-hidden /> {t("PDF saqlash / chop etish")}
    </button>
  );
}
