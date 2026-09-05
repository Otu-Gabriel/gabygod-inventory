"use client";

import type { CSSProperties } from "react";

/** Shared palette for report pie charts. */
export const REPORT_PIE_COLORS = [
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

/** Tooltip styles that work in light and dark mode. */
export const CHART_TOOLTIP_STYLE = {
  content: {
    backgroundColor: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: "8px",
    color: "hsl(var(--popover-foreground))",
  } as CSSProperties,
  label: { color: "hsl(var(--popover-foreground))" } as CSSProperties,
  item: { color: "hsl(var(--popover-foreground))" } as CSSProperties,
  muted: { color: "hsl(var(--muted-foreground))" } as CSSProperties,
};

type PieTooltipPayload = {
  name: string;
  value: number;
  payload?: {
    category?: string;
    count?: number;
  };
};

export function ReportPieTooltip(props: {
  active?: boolean;
  payload?: PieTooltipPayload[];
  formatValue: (value: number) => string;
  showProductCount?: boolean;
}) {
  const { active, payload, formatValue, showProductCount = false } = props;

  if (!active || !payload?.length) return null;

  const item = payload[0];
  const name = item.payload?.category ?? item.name ?? "";
  const count = item.payload?.count;

  const compactText: CSSProperties = {
    ...CHART_TOOLTIP_STYLE.item,
    fontSize: "0.65rem",
    lineHeight: 1.3,
  };

  return (
    <div
      style={{
        ...CHART_TOOLTIP_STYLE.content,
        padding: "4px 8px",
        borderRadius: "6px",
        maxWidth: "10rem",
      }}
    >
      <div
        style={{
          ...CHART_TOOLTIP_STYLE.label,
          fontSize: "0.7rem",
          fontWeight: 600,
          lineHeight: 1.25,
          marginBottom: 2,
        }}
      >
        {name}
      </div>
      <div style={compactText}>
        {formatValue(item.value)}
        {showProductCount && count != null ? (
          <span style={CHART_TOOLTIP_STYLE.muted}> · {count.toLocaleString()}</span>
        ) : null}
      </div>
    </div>
  );
}

export function ReportPieCategoryLegend(props: {
  items: Array<{ category: string; value: number; count?: number }>;
  formatValue: (value: number) => string;
  title?: string;
  showProductCount?: boolean;
}) {
  const {
    items,
    formatValue,
    title = "Categories",
    showProductCount = false,
  } = props;

  const total = items.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="w-full space-y-3 lg:min-w-[200px] lg:flex-1">
      <h4 className="mb-2 text-sm font-semibold">{title}</h4>
      {items.map((entry, index) => {
        const percentage =
          total > 0 ? Math.round((entry.value / total) * 100) : 0;

        return (
          <div key={entry.category} className="flex items-center gap-3">
            <div
              className="h-4 w-4 shrink-0 rounded-full"
              style={{
                backgroundColor: REPORT_PIE_COLORS[index % REPORT_PIE_COLORS.length],
              }}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{entry.category}</div>
              <div className="text-xs text-muted-foreground">
                {formatValue(entry.value)} ({percentage}%)
                {showProductCount && entry.count != null
                  ? ` · ${entry.count.toLocaleString()} product${entry.count === 1 ? "" : "s"}`
                  : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
