"use client";

import { useId, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * The drawn part of the dashboard charts. Recharts is the heaviest script of the
 * app, so nothing imports this file directly: the charts next to it load it with
 * next/dynamic once the page is already readable. Tabs, legends and the tables
 * for screen readers stay in those charts. Every plot fills its parent, which
 * must have a fixed height, so the page does not move when the plot arrives.
 */

const TICK = { fill: "var(--muted)", fontSize: 12 };
const TOOLTIP_BOX = "rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-card";

function shortDay(day: string) {
  const [, month, date] = day.split("-");
  return `${date}.${month}`;
}

/** One metric per day as a filled line; days without a value are gaps. */
export function AreaPlot<Point extends { day: string; value: number | null; count: number }>({
  points,
  color,
  fillOpacity,
  yAxis,
  details,
  emptyText,
}: {
  points: Point[];
  color: string;
  /** Opacity of the fill right under the line; it fades out towards the bottom. */
  fillOpacity: number;
  yAxis: { domain: [number, number | "auto"]; ticks?: number[]; allowDecimals?: boolean };
  /** Tooltip of a day with practice, under its date. */
  details: (point: Point) => ReactNode;
  /** Tooltip of a day without practice. */
  emptyText: string;
}) {
  const gradientId = useId().replace(/:/g, "");
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={fillOpacity} />
            <stop offset="100%" stopColor={color} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} tick={TICK} minTickGap={18} />
        <YAxis {...yAxis} tickLine={false} axisLine={false} tick={TICK} />
        <Tooltip
          cursor={{ stroke: "var(--muted)", strokeWidth: 1, strokeDasharray: "3 3" }}
          content={({ active, payload }) => {
            const p = payload?.[0]?.payload as Point | undefined;
            if (!active || !p) return null;
            return (
              <div className={TOOLTIP_BOX}>
                <div className="font-semibold">{shortDay(p.day)}</div>
                {p.count ? details(p) : <div className="text-muted">{emptyText}</div>}
              </div>
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={{ r: 3.5, fill: color, stroke: "var(--surface)", strokeWidth: 2 }}
          activeDot={{ r: 6, fill: color, stroke: "var(--surface)", strokeWidth: 2 }}
          connectNulls={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export type DonutSlice = { name: string; value: number; color: string };

/** Shares as a ring; a plain grey ring when there is nothing to show. */
export function DonutPlot({ slices, details }: { slices: DonutSlice[]; details: (slice: DonutSlice) => ReactNode }) {
  const empty = slices.every((s) => s.value === 0);
  const data = empty ? [{ name: "—", value: 1, color: "var(--surface-2)" }] : slices;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" innerRadius="70%" outerRadius="100%" paddingAngle={empty ? 0 : 2}
          stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.color} />
          ))}
        </Pie>
        {empty ? null : (
          <Tooltip
            content={({ active, payload }) => {
              const slice = payload?.[0]?.payload as DonutSlice | undefined;
              return active && slice ? <div className={TOOLTIP_BOX}>{details(slice)}</div> : null;
            }}
          />
        )}
      </PieChart>
    </ResponsiveContainer>
  );
}
