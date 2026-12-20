"use client";

import { Check, Minus, X } from "lucide-react";
import dynamic from "next/dynamic";
import type { Verdict } from "@/db/schema";
import { useI18n } from "@/i18n/client";
import { VERDICT_LABEL } from "@/lib/verdict";

const SLICES: { verdict: Verdict; color: string; icon: typeof Check }[] = [
  { verdict: "correct", color: "var(--good)", icon: Check },
  { verdict: "partial", color: "var(--warn)", icon: Minus },
  { verdict: "missed", color: "var(--bad)", icon: X },
];

/** If the script does not arrive, the total and the legend still say everything. */
const NoPlot = () => null;
/** Recharts, loaded after the page (see plots.tsx). */
const Plot = dynamic(() => import("./plots").then((m) => m.DonutPlot, () => NoPlot), { ssr: false });

/** Share of correct / partial / missed attempts; status colors always come with icon + label. */
export function VerdictDonut({ distribution }: { distribution: Record<Verdict, number> }) {
  const { t } = useI18n();
  const total = SLICES.reduce((sum, s) => sum + distribution[s.verdict], 0);
  const data = SLICES.map((s) => ({ ...s, name: t(VERDICT_LABEL[s.verdict]), value: distribution[s.verdict] }));
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-52 w-52">
        <Plot slices={data} details={(s) => <><b>{s.name}</b>: {t("{n} ta", { n: s.value })} ({pct(s.value)}%)</>} />
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-3xl font-bold tabular-nums">{total}</div>
            <div className="text-xs text-muted">{t("urinish")}</div>
          </div>
        </div>
      </div>
      <ul className="mt-5 grid w-full grid-cols-3 gap-2">
        {data.map(({ verdict, name, value, color, icon: Icon }) => (
          <li key={verdict} className="text-center">
            <div className="text-2xl font-bold tabular-nums">
              {pct(value)}<sup className="text-xs font-semibold">%</sup>
            </div>
            <div className="mt-1 flex items-center justify-center gap-1 text-xs text-muted">
              <span className="grid size-4 place-items-center rounded-full text-white" style={{ background: color }}>
                <Icon className="size-3" aria-hidden />
              </span>
              {name}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
