"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Match report pie chart height so legend scroll area aligns with the plot. */
export const PIE_CHART_LEGEND_MAX_HEIGHT = 200;

export const PIE_CHART_COLORS = [
  "hsl(25, 95%, 53%)",
  "hsl(199, 55%, 38%)",
  "hsl(25, 80%, 44%)",
  "hsl(199, 40%, 48%)",
  "hsl(142, 65%, 42%)",
  "hsl(45, 90%, 48%)",
  "hsl(25, 70%, 62%)",
  "hsl(199, 35%, 55%)",
  "hsl(168, 55%, 40%)",
  "hsl(32, 85%, 55%)",
];

export function PieChartLegendLayout({
  chart,
  legend,
  className,
  legendClassName,
  variant = "stack",
}: {
  chart: ReactNode;
  legend: ReactNode;
  className?: string;
  legendClassName?: string;
  /** `side` keeps a fixed right legend so paired pies stay the same size. */
  variant?: "stack" | "side";
}) {
  const sideLegend = variant === "side";

  return (
    <div
      className={cn(
        sideLegend
          ? "flex flex-row items-center gap-3"
          : "flex flex-col items-stretch gap-4 lg:flex-row lg:items-start",
        className
      )}
    >
      <div className="min-w-0 flex-1">{chart}</div>
      <div
        className={cn(
          sideLegend
            ? "w-[10.75rem] shrink-0 sm:w-[11.5rem]"
            : "w-full min-w-0 lg:w-[min(100%,17.5rem)] lg:shrink-0",
          legendClassName
        )}
      >
        {legend}
      </div>
    </div>
  );
}

export function ScrollablePieLegend({
  title,
  children,
  maxHeight = PIE_CHART_LEGEND_MAX_HEIGHT,
}: {
  title?: string;
  children: ReactNode;
  maxHeight?: number;
}) {
  return (
    <div className="flex min-h-0 w-full flex-col">
      {title ? (
        <h4 className="mb-2 shrink-0 text-sm font-semibold">{title}</h4>
      ) : null}
      <div
        className="min-h-0 overflow-x-hidden overflow-y-auto overscroll-y-contain pr-1 [scrollbar-width:thin]"
        style={{ maxHeight }}
      >
        <div className="space-y-2">{children}</div>
      </div>
    </div>
  );
}

export type PieLegendItem = {
  label: string;
  value: number;
  count?: number;
};

export function PieCategoryLegendList({
  items,
  formatValue,
  showProductCount = false,
  colors = PIE_CHART_COLORS,
}: {
  items: PieLegendItem[];
  formatValue: (value: number) => string;
  showProductCount?: boolean;
  colors?: string[];
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0);

  return (
    <>
      {items.map((entry, index) => {
        const percentage =
          total > 0 ? Math.round((entry.value / total) * 100) : 0;

        return (
          <div key={entry.label} className="flex items-start gap-2">
            <div
              className="mt-0.5 h-3 w-3 shrink-0 rounded-full"
              style={{
                backgroundColor: colors[index % colors.length],
              }}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium leading-tight">
                {entry.label}
              </div>
              <div className="text-[0.7rem] leading-snug text-muted-foreground">
                {formatValue(entry.value)} ({percentage}%)
                {showProductCount && entry.count != null
                  ? ` · ${entry.count.toLocaleString()} product${entry.count === 1 ? "" : "s"}`
                  : null}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

export function PieCountLegendList({
  items,
  colors = PIE_CHART_COLORS,
}: {
  items: Array<{ label: string; count: number }>;
  colors?: string[];
}) {
  const total = items.reduce((sum, item) => sum + item.count, 0);

  return (
    <>
      {items.map((entry, index) => {
        const percentage =
          total > 0 ? Math.round((entry.count / total) * 100) : 0;

        return (
          <div key={entry.label} className="flex items-center gap-3">
            <div
              className="h-4 w-4 shrink-0 rounded-full"
              style={{
                backgroundColor: colors[index % colors.length],
              }}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{entry.label}</div>
              <div className="text-xs text-muted-foreground">
                {entry.count.toLocaleString()} ({percentage}%)
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}
