"use client";

import dynamic from "next/dynamic";
import { useI18n } from "@/i18n/client";
import { PlotMissing } from "./plot-missing";

export type TrendPoint = { day: string; value: number | null; count: number };

/** Recharts, loaded after the page (see plots.tsx). */
const Plot = dynamic(() => import("./plots").then((m) => m.AreaPlot<TrendPoint>, () => PlotMissing), { ssr: false });

/** Single-metric daily trend (0–100) with gaps on days without data. */
export function TrendChart({
  points,
  label,
  unit = "",
  countLabel,
  color = "var(--chart-2)",
  height = 220,
}: {
  points: TrendPoint[];
  label: string;
  unit?: string;
  countLabel: string;
  color?: string;
  height?: number;
}) {
  const { t } = useI18n();
  return (
    <div>
      <div className="w-full" style={{ height }}>
        <Plot
          points={points}
          color={color}
          fillOpacity={0.3}
          yAxis={{ domain: [0, 100], ticks: [0, 50, 100] }}
          details={(p) => (
            <>
              <div>{label}: <b className="tabular-nums">{p.value ?? "—"}{unit}</b></div>
              <div className="text-muted">{p.count} {countLabel}</div>
            </>
          )}
          emptyText={t("Maʼlumot yoʻq")}
        />
      </div>
      <table className="sr-only">
        <caption>{t("{what}, kunlar boʻyicha", { what: label })}</caption>
        <thead><tr><th>{t("Kun")}</th><th>{label}</th><th>{t("Soni")}</th></tr></thead>
        <tbody>{points.map((p) => <tr key={p.day}><td>{p.day}</td><td>{p.value ?? "—"}</td><td>{p.count}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
