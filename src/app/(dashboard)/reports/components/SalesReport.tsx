"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { formatDate } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import {
  REPORT_CHART_HEIGHT,
  REPORT_CHART_ANGLED_XAXIS_HEIGHT,
  REPORT_PIE_OUTER_RADIUS,
  REPORT_PIE_INNER_RADIUS,
  reportMetricGridClass,
} from "@/lib/reports-chart";
import { ReportPageSkeleton } from "@/components/ui/table-skeletons";
import { ReportMetricCard, reportMetricValueClass } from "./ReportMetricCard";
import { DollarSign, ShoppingCart, BadgePercent } from "lucide-react";
import { fetchReportData, EMPTY_SALES_SUMMARY } from "./report-fetch";
import { ReportLoadError } from "./ReportLoadError";
import {
  PieChartLegendLayout,
  REPORT_PIE_COLORS,
  ReportPieCategoryLegend,
} from "./report-pie-chart";

interface SalesReportProps {
  startDate: string;
  endDate: string;
}

// Tooltip styles that work in light and dark mode (Recharts injects defaults that hide text in dark mode)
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

export function SalesReport({ startDate, endDate }: SalesReportProps) {
  const formatCurrency = useCurrency();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, [startDate, endDate]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    const result = await fetchReportData("sales", startDate, endDate);
    if (result.ok) {
      setData(result.data);
    } else {
      setData(null);
      setError(result.error);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <ReportPageSkeleton
        summaryCards={3}
        summaryGridClassName="grid-cols-2 lg:grid-cols-4"
        chartCards={2}
        tables={[{ columns: 3, rows: 8 }]}
      />
    );
  }

  if (error) {
    return <ReportLoadError message={error} />;
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-muted-foreground">No data available</p>
        </CardContent>
      </Card>
    );
  }

  const summary = data.summary ?? EMPTY_SALES_SUMMARY;
  const dailySales = data.dailySales ?? [];
  const categorySales = data.categorySales ?? [];
  const topProducts = data.topProducts ?? [];
  const paymentMethods = data.paymentMethods ?? [];

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className={reportMetricGridClass}>
        <ReportMetricCard
          title="Total Revenue"
          icon={DollarSign}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(summary.totalRevenue)}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Total Orders"
          icon={ShoppingCart}
          iconClassName="bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
        >
          <div className={reportMetricValueClass}>
            {summary.totalOrders}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Average Order Value"
          icon={BadgePercent}
          iconClassName="bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-300"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(summary.averageOrderValue)}
          </div>
        </ReportMetricCard>
      </div>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Daily Sales</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={REPORT_CHART_HEIGHT}>
              <LineChart data={dailySales}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--muted))"
                />
                <XAxis
                  dataKey="date"
                  stroke="hsl(var(--muted-foreground))"
                  style={{ fontSize: "0.75rem" }}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  style={{ fontSize: "0.75rem" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    color: "hsl(var(--popover-foreground))",
                  }}
                  labelStyle={{ color: "hsl(var(--popover-foreground))" }}
                  formatter={(value: number) => formatCurrency(value)}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="hsl(25, 95%, 53%)"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader>
            <CardTitle>
              Sales by Category
              {startDate || endDate
                ? ` (${startDate ? formatDate(startDate) : "Start"} - ${endDate ? formatDate(endDate) : "End"})`
                : " (All Time)"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!categorySales || categorySales.length === 0 ? (
              <div
                className="flex items-center justify-center text-muted-foreground"
                style={{ height: REPORT_CHART_HEIGHT }}
              >
                No sales data for selected period
              </div>
            ) : (
              <PieChartLegendLayout
                chart={
                  <ResponsiveContainer width="100%" height={REPORT_CHART_HEIGHT}>
                    <PieChart>
                      <Pie
                        data={categorySales}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={(entry: any) => {
                          const total = categorySales.reduce(
                            (sum: number, item: any) => sum + item.value,
                            0,
                          );
                          const percentage =
                            total > 0
                              ? Math.round((entry.value / total) * 100)
                              : 0;
                          return percentage > 5 ? `${percentage}%` : "";
                        }}
                        outerRadius={REPORT_PIE_OUTER_RADIUS}
                        innerRadius={REPORT_PIE_INNER_RADIUS}
                        fill="hsl(25, 95%, 53%)"
                        dataKey="value"
                        paddingAngle={2}
                      >
                        {categorySales.map((entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={REPORT_PIE_COLORS[index % REPORT_PIE_COLORS.length]}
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
                }
                legend={
                  <ReportPieCategoryLegend
                    items={categorySales.map((entry: any) => ({
                      category: entry.category || entry.name,
                      value: entry.value,
                    }))}
                    formatValue={formatCurrency}
                  />
                }
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Top Products</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={REPORT_CHART_HEIGHT}>
              <BarChart data={topProducts.slice(0, 10)}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--muted))"
                />
                <XAxis
                  dataKey="name"
                  stroke="hsl(var(--muted-foreground))"
                  style={{ fontSize: "0.75rem" }}
                  angle={-45}
                  textAnchor="end"
                  height={REPORT_CHART_ANGLED_XAXIS_HEIGHT}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  style={{ fontSize: "0.75rem" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    color: "hsl(var(--popover-foreground))",
                  }}
                  labelStyle={{ color: "hsl(var(--popover-foreground))" }}
                  formatter={(value: number) => formatCurrency(value)}
                />
                <Bar dataKey="revenue" fill="hsl(25, 95%, 53%)" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Payment Methods</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={REPORT_CHART_HEIGHT}>
              <BarChart data={paymentMethods}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--muted))"
                />
                <XAxis
                  dataKey="method"
                  stroke="hsl(var(--muted-foreground))"
                  style={{ fontSize: "0.75rem" }}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  style={{ fontSize: "0.75rem" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    color: "hsl(var(--popover-foreground))",
                  }}
                  labelStyle={{ color: "hsl(var(--popover-foreground))" }}
                  formatter={(value: number) => formatCurrency(value)}
                />
                <Bar dataKey="value" fill="hsl(199, 55%, 38%)" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Top Products Table */}
      <Card className="bg-card">
        <CardHeader>
          <CardTitle>Top Selling Products</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product Name</TableHead>
                <TableHead>Quantity Sold</TableHead>
                <TableHead>Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topProducts.slice(0, 10).map((product: any) => (
                <TableRow key={product.name}>
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell>{product.quantity}</TableCell>
                  <TableCell>{formatCurrency(product.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
