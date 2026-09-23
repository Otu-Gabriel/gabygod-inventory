"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrency } from "@/hooks/useCurrency";
import { cn } from "@/lib/utils";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
  dashboardKpiCardTitleClass,
  dashboardKpiSubtextClass,
  dashboardKpiValueClass,
} from "@/lib/dashboard-card";

export type MixDonutSlice = {
  key: string;
  label: string;
  amount: number;
  color?: string;
};

/** Shared so the finance loading skeleton matches the live pie cards. */
export const mixDonutMinHeightClass = "min-h-[12rem]";
export const mixDonutChartBoxClass =
  "relative h-[7rem] w-[7rem] shrink-0 sm:h-[8rem] sm:w-[8rem]";

const FALLBACK_COLORS = [
  "hsl(38, 92%, 50%)",
  "hsl(211, 90%, 48%)",
  "hsl(25, 95%, 53%)",
  "hsl(142, 65%, 42%)",
  "hsl(220, 10%, 55%)",
];

function sliceColor(slice: MixDonutSlice, index: number) {
  return slice.color ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

export function MixDonutCard({
  title,
  total,
  subtitle,
  slices,
  emptyLabel,
  className,
  formatValue,
  breakdown,
}: {
  title: string;
  total: number;
  subtitle?: string;
  slices: MixDonutSlice[];
  emptyLabel: string;
  className?: string;
  formatValue?: (value: number) => string;
  breakdown?: Array<{ key: string; label: string; amount: number }>;
}) {
  const formatCurrency = useCurrency();
  const format = formatValue ?? formatCurrency;
  const chartData = slices.filter((row) => row.amount > 0);
  const sum = chartData.reduce((acc, row) => acc + row.amount, 0);
  const hasSlices = chartData.length > 0 && sum > 0;
  const sourceRows = breakdown ?? [];

  return (
    <Card
      className={cn(
        dashboardKpiCardClass,
        mixDonutMinHeightClass,
        "h-full justify-between overflow-hidden",
        className
      )}
    >
      <CardHeader className={dashboardKpiCardHeaderClass}>
        <CardTitle
          className={cn(
            dashboardKpiCardTitleClass,
            "min-w-0 flex-1 line-clamp-2 leading-tight"
          )}
        >
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent
        className={cn(
          dashboardKpiCardContentClass,
          "flex min-h-0 flex-1 flex-col"
        )}
      >
        <div className={dashboardKpiValueClass}>{format(total)}</div>
        {subtitle ? (
          <p className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}>
            {subtitle}
          </p>
        ) : null}
        {sourceRows.length > 0 ? (
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
            {sourceRows.map((row) => (
              <li
                key={row.key}
                className="min-w-0 text-[0.6rem] leading-tight text-muted-foreground sm:text-[0.65rem]"
              >
                <span>{row.label}</span>{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {format(row.amount)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto flex min-h-0 flex-1 items-center gap-2 pt-1">
          {hasSlices ? (
            <ul className="min-w-0 flex-1 space-y-1">
              {chartData.map((row, index) => {
                const pct = Math.round((row.amount / sum) * 100);
                return (
                  <li key={row.key} className="flex items-start gap-1.5">
                    <span
                      className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: sliceColor(row, index) }}
                    />
                    <div className="flex min-w-0 flex-col leading-tight">
                      <span className="truncate text-[0.6rem] font-semibold tabular-nums text-foreground sm:text-[0.65rem]">
                        {pct}% {row.label}
                      </span>
                      <span className="truncate text-[0.6rem] text-muted-foreground">
                        {format(row.amount)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p
              className={cn(
                dashboardKpiSubtextClass,
                "min-w-0 flex-1 text-muted-foreground"
              )}
            >
              {emptyLabel}
            </p>
          )}
          <div className={mixDonutChartBoxClass}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    hasSlices
                      ? chartData
                      : [{ key: "empty", label: emptyLabel, amount: 1 }]
                  }
                  dataKey="amount"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="58%"
                  outerRadius="92%"
                  paddingAngle={hasSlices ? 3 : 0}
                  stroke="hsl(var(--card))"
                  strokeWidth={2}
                  startAngle={90}
                  endAngle={-270}
                >
                  {(hasSlices
                    ? chartData
                    : [{ key: "empty", label: emptyLabel, amount: 1 }]
                  ).map((row, index) => (
                    <Cell
                      key={row.key}
                      fill={
                        hasSlices
                          ? sliceColor(row, index)
                          : "hsl(var(--muted))"
                      }
                    />
                  ))}
                </Pie>
                {hasSlices ? (
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      format(value),
                      name,
                    ]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                      color: "hsl(var(--popover-foreground))",
                      fontSize: "0.7rem",
                    }}
                  />
                ) : null}
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
