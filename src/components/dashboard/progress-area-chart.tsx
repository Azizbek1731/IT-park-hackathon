"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { DailyPoint } from "@/lib/queries";
import { PlotMissing } from "./plot-missing";

type Metric = "score" | "count";

const METRICS: { id: Metric; label: string; color: string }[] = [
  { id: "score", label: "Oʻrtacha ball", color: "var(--chart-1)" },
  { id: "count", label: "Urinishlar", color: "var(--chart-2)" },
];

type Point = DailyPoint & { value: number | null };

/** Recharts, loaded after the page (see plots.tsx). */
const Plot = dynamic(() => import("./plots").then((m) => m.AreaPlot<Point>, () => PlotMissing), { ssr: false });

/**
 * One metric at a time (never two y-scales): the tabs switch between the daily
 * average score and the number of attempts. Days without practice are gaps.
 */
export function ProgressAreaChart({ points, height = 260 }: { points: DailyPoint[]; height?: number }) {
  const { t } = useI18n();
  const [metric, setMetric] = useState<Metric>("score");
  const current = METRICS.find((m) => m.id === metric)!;
  const data = points.map((p) => ({
    day: p.day,
    value: metric === "score" ? p.avgScore : p.count || null,
    count: p.count,
    avgScore: p.avgScore,
  }));

  return (
    <div>
      <div role="tablist" aria-label={t("Koʻrsatkich")} className="flex gap-5 border-b border-border text-sm">
        {METRICS.map((m) => (
          <button
            key={m.id}
            role="tab"
            type="button"
            aria-selected={metric === m.id}
            onClick={() => setMetric(m.id)}
            className={cn(
              "-mb-px border-b-2 pb-2 font-semibold uppercase tracking-wide transition-colors",
              metric === m.id ? "border-primary text-primary" : "border-transparent text-muted hover:text-text",
            )}
          >
            {t(m.label)}
          </button>
        ))}
      </div>
      <div className="mt-4 w-full" style={{ height }}>
        <Plot
          points={data}
          color={current.color}
          fillOpacity={0.35}
          yAxis={{ domain: metric === "score" ? [0, 100] : [0, "auto"], allowDecimals: false }}
          details={(p) => (
            <>
              <div>{t("Oʻrtacha ball")}: <b className="tabular-nums">{p.avgScore ?? "—"}</b></div>
              <div className="text-muted">{t("{n} ta urinish", { n: p.count })}</div>
            </>
          )}
          emptyText="Mashq qilinmagan"
        />
      </div>
      <table className="sr-only">
        <caption>{t("{what}, kunlar boʻyicha", { what: t(current.label) })}</caption>
        <thead><tr><th>{t("Kun")}</th><th>{t("Oʻrtacha ball")}</th><th>{t("Urinishlar")}</th></tr></thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}><td>{p.day}</td><td>{p.avgScore ?? "—"}</td><td>{p.count}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
