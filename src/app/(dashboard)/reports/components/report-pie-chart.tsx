"use client";

import type { CSSProperties } from "react";
import {
  PieCategoryLegendList,
  PIE_CHART_COLORS,
  ScrollablePieLegend,
} from "@/components/charts/pie-chart-legend";

/** Shared palette for report pie charts. */
export const REPORT_PIE_COLORS = PIE_CHART_COLORS;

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
  colors?: string[];
}) {
  const {
    items,
    formatValue,
    title,
    showProductCount = false,
    colors = REPORT_PIE_COLORS,
  } = props;

  return (
    <ScrollablePieLegend title={title}>
      <PieCategoryLegendList
        items={items.map((item) => ({
          label: item.category,
          value: item.value,
          count: item.count,
        }))}
        formatValue={formatValue}
        showProductCount={showProductCount}
        colors={colors}
      />
    </ScrollablePieLegend>
  );
}

export {
  PieChartLegendLayout,
  ScrollablePieLegend,
  PieCategoryLegendList,
  PieCountLegendList,
} from "@/components/charts/pie-chart-legend";
