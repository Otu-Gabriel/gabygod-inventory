"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import { Clock, PieChart as PieChartIcon, BarChart3 } from "lucide-react";
import { useCurrency } from "@/hooks/useCurrency";
import { cn } from "@/lib/utils";
import {
  PieChartLegendLayout,
  PieCategoryLegendList,
  PIE_CHART_COLORS,
  PIE_CHART_LEGEND_MAX_HEIGHT,
  ScrollablePieLegend,
} from "@/components/charts/pie-chart-legend";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderClass,
  dashboardSectionCardTitleClass,
  dashboardSectionChartContentClass,
  dashboardChartHeight,
  dashboardSectionIconClass,
} from "@/lib/dashboard-card";

interface SalesOverviewProps {
  data: Array<{
    hour: string;
    revenue: number;
  }>;
}

export function SalesOverview({ data }: SalesOverviewProps) {
  const formatCurrency = useCurrency();

  return (
    <Card className={dashboardSectionCardClass}>
      <CardHeader className={dashboardSectionCardHeaderClass}>
        <CardTitle className={dashboardSectionCardTitleClass}>
          Today&apos;s Sales by Hour
        </CardTitle>
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-md",
            dashboardSectionIconClass,
            "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300",
          )}
        >
          <Clock className="h-3.5 w-3.5" aria-hidden />
        </div>
      </CardHeader>
      <CardContent className={dashboardSectionChartContentClass}>
        <ResponsiveContainer width="100%" height={dashboardChartHeight}>
          <LineChart
            data={data}
            margin={{ top: 4, right: 4, left: -18, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted))" />
            <XAxis
              dataKey="hour"
              stroke="hsl(var(--muted-foreground))"
              tick={{ fontSize: "0.65rem" }}
              angle={-40}
              textAnchor="end"
              height={46}
              interval="preserveStartEnd"
            />
            <YAxis
              stroke="hsl(var(--muted-foreground))"
              tick={{ fontSize: "0.65rem" }}
              width={36}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
                color: "hsl(var(--popover-foreground))",
              }}
              formatter={(value: number) => formatCurrency(value)}
            />
            <Line
              type="monotone"
              dataKey="revenue"
              stroke="hsl(25, 95%, 53%)"
              strokeWidth={2}
              name="Revenue"
              dot={{ fill: "hsl(25, 95%, 53%)", r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

interface TopProductsTodayProps {
  data: Array<{ name: string; quantity: number }>;
}

export function TopProductsToday({ data }: TopProductsTodayProps) {
  if (data.length === 0) {
    return (
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderClass}>
          <CardTitle className={dashboardSectionCardTitleClass}>
            Most sold today (units)
          </CardTitle>
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-md",
              dashboardSectionIconClass,
              "bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300",
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden />
          </div>
        </CardHeader>
        <CardContent className={dashboardSectionChartContentClass}>
          <div className="flex h-[168px] items-center justify-center text-xs text-muted-foreground">
            No sales today
          </div>
        </CardContent>
      </Card>
    );
  }

  const chartData = data.map((d) => ({
    ...d,
    shortName: d.name.length > 14 ? `${d.name.slice(0, 12)}…` : d.name,
  }));

  return (
    <Card className={dashboardSectionCardClass}>
      <CardHeader className={dashboardSectionCardHeaderClass}>
        <CardTitle className={dashboardSectionCardTitleClass}>
          Most sold today (units)
        </CardTitle>
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-md",
            dashboardSectionIconClass,
            "bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300",
          )}
        >
          <BarChart3 className="h-3.5 w-3.5" aria-hidden />
        </div>
      </CardHeader>
      <CardContent className={dashboardSectionChartContentClass}>
        <ResponsiveContainer width="100%" height={dashboardChartHeight}>
          <BarChart
            data={chartData}
            margin={{ top: 4, right: 4, left: -14, bottom: 2 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted))" />
            <XAxis
              dataKey="shortName"
              stroke="hsl(var(--muted-foreground))"
              tick={{ fontSize: "0.65rem" }}
              interval={0}
              angle={-30}
              textAnchor="end"
              height={52}
            />
            <YAxis
              stroke="hsl(var(--muted-foreground))"
              tick={{ fontSize: "0.65rem" }}
              width={28}
              allowDecimals={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
                color: "hsl(var(--popover-foreground))",
                fontSize: "0.75rem",
              }}
              formatter={(value: number) => [value, "Units"]}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.name ?? ""}
            />
            <Bar
              dataKey="quantity"
              name="Units sold"
              fill="hsl(199, 55%, 42%)"
              radius={[3, 3, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

interface CategorySalesProps {
  data: Array<{
    category: string;
    value: number;
    percentage: number;
  }>;
}

// / Tooltip styles that work in light and dark mode (Recharts injects defaults that hide text in dark mode)
const CHART_TOOLTIP_STYLE = {
  content: {
    backgroundColor: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: "8px",
    color: "hsl(var(--popover-foreground))",
  } as React.CSSProperties,
  label: { color: "hsl(var(--popover-foreground))" } as React.CSSProperties,
  item: { color: "hsl(var(--popover-foreground))" } as React.CSSProperties,
};

// Custom Pie chart tooltip so text is always visible (Recharts default content can ignore contentStyle in dark mode)
function PieChartTooltipContent(props: {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    payload?: { category?: string };
  }>;
  formatter: (value: number) => string;
}) {
  const { active, payload, formatter } = props;
  if (!active || !payload?.length) return null;
  const item = payload[0];
  const label = item.payload?.category ?? item.name ?? "";
  const value = formatter(item.value);
  return (
    <div
      style={{
        ...CHART_TOOLTIP_STYLE.content,
        padding: "8px 12px",
      }}
    >
      <div style={CHART_TOOLTIP_STYLE.label}>{label}</div>
      <div style={{ ...CHART_TOOLTIP_STYLE.item, fontWeight: 600 }}>
        {value}
      </div>
    </div>
  );
}

export function SalesByCategory({ data }: CategorySalesProps) {
  const formatCurrency = useCurrency();

  if (data.length === 0) {
    return (
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderClass}>
          <CardTitle className={dashboardSectionCardTitleClass}>
            Today&apos;s Sales by Category
          </CardTitle>
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-md",
              dashboardSectionIconClass,
              "bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-300",
            )}
          >
            <PieChartIcon className="h-3.5 w-3.5" aria-hidden />
          </div>
        </CardHeader>
        <CardContent className={dashboardSectionChartContentClass}>
          <div className="flex h-[168px] items-center justify-center text-xs text-muted-foreground">
            No sales data for today
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={dashboardSectionCardClass}>
      <CardHeader className={dashboardSectionCardHeaderClass}>
        <CardTitle className={dashboardSectionCardTitleClass}>
          Today&apos;s Sales by Category
        </CardTitle>
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-md",
            dashboardSectionIconClass,
            "bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-300",
          )}
        >
          <PieChartIcon className="h-3.5 w-3.5" aria-hidden />
        </div>
      </CardHeader>
      <CardContent className={dashboardSectionChartContentClass}>
        <PieChartLegendLayout
          className="lg:items-center lg:gap-2"
          legendClassName="lg:w-[8.75rem] lg:pl-2"
          chart={
            <div className="h-[168px] w-full sm:h-[188px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <Pie
                    data={data}
                    dataKey="value"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ percentage }) =>
                      percentage > 10 ? `${percentage}%` : ""
                    }
                    outerRadius="92%"
                    innerRadius="46%"
                    fill="hsl(25, 95%, 53%)"
                    paddingAngle={2}
                  >
                    {data.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={PIE_CHART_COLORS[index % PIE_CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    content={
                      <PieChartTooltipContent formatter={formatCurrency} />
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          }
          legend={
            <ScrollablePieLegend
              title="Categories"
              maxHeight={PIE_CHART_LEGEND_MAX_HEIGHT}
            >
              <PieCategoryLegendList
                items={data.map((entry) => ({
                  label: entry.category,
                  value: entry.value,
                }))}
                formatValue={formatCurrency}
                colors={PIE_CHART_COLORS}
              />
            </ScrollablePieLegend>
          }
        />
      </CardContent>
    </Card>
  );
}
