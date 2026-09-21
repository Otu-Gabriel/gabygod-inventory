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
}: {
  title: string;
  total: number;
  subtitle: string;
  slices: MixDonutSlice[];
  emptyLabel: string;
  className?: string;
  formatValue?: (value: number) => string;
}) {
  const formatCurrency = useCurrency();
  const format = formatValue ?? formatCurrency;
  const chartData = slices.filter((row) => row.amount > 0);
  const sum = chartData.reduce((acc, row) => acc + row.amount, 0);
  const hasSlices = chartData.length > 0 && sum > 0;

  return (
    <Card
      className={cn(
        dashboardKpiCardClass,
        "h-full min-h-[13rem] justify-between overflow-hidden",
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
          "flex min-h-0 flex-1 flex-col gap-1"
        )}
      >
        <div className={cn(dashboardKpiValueClass, "text-base sm:text-lg")}>
          {format(total)}
        </div>
        <p className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}>
          {subtitle}
        </p>
        <div className="mt-auto flex min-h-0 flex-1 items-center gap-3 pt-2">
          {hasSlices ? (
            <ul className="min-w-0 flex-1 space-y-1.5">
              {chartData.map((row, index) => {
                const pct = Math.round((row.amount / sum) * 100);
                return (
                  <li key={row.key} className="flex items-start gap-1.5">
                    <span
                      className="mt-0.5 h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: sliceColor(row, index) }}
                    />
                    <div className="min-w-0 leading-tight">
                      <div className="text-[0.65rem] font-semibold tabular-nums text-foreground">
                        {pct}% {row.label}
                      </div>
                      <div className="truncate text-[0.6rem] text-muted-foreground">
                        {format(row.amount)}
                      </div>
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
          <div className="relative h-[7.5rem] w-[7.5rem] shrink-0 sm:h-[8.25rem] sm:w-[8.25rem]">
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
                  strokeWidth={3}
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
