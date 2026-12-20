"use client";

import { useI18n } from "@/i18n/client";

/**
 * In place of a plot whose script did not arrive (weak internet, or a deploy
 * while the page was open). Without it that one file takes the whole page down.
 */
export function PlotMissing() {
  const { t } = useI18n();
  return (
    <p className="grid h-full place-items-center text-center text-sm text-muted">
      {t("Grafik yuklanmadi. Internetni tekshirib, sahifani yangilang.")}
    </p>
  );
}
