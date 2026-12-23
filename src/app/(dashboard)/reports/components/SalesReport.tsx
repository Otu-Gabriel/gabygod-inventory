"use client";

import { useState, useEffect, useCallback } from "react";
import { useActiveBranchChangedRefetch } from "@/hooks/useActiveBranchChangedRefetch";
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
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { formatDate } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import {
  REPORT_CHART_HEIGHT,
  REPORT_CHART_ANGLED_XAXIS_HEIGHT,
  REPORT_PIE_OUTER_RADIUS,
  REPORT_PIE_INNER_RADIUS,
  reportSalesMetricGridClass,
} from "@/lib/reports-chart";
import { ReportPageSkeleton } from "@/components/ui/table-skeletons";
import { ReportMetricCard, reportMetricValueClass } from "./ReportMetricCard";
import { BadgePercent, DollarSign, ShoppingCart } from "lucide-react";
import { fetchReportData, EMPTY_SALES_SUMMARY } from "./report-fetch";
import { ReportLoadError } from "./ReportLoadError";
import { CashDrawerCard } from "@/components/charts/cash-drawer-card";
import { FinancialOverviewSkeleton } from "./FinancialOverviewCards";
import type { DrawerCashSummary } from "@/lib/cash-drawer";
import {
  PieChartLegendLayout,
  REPORT_PIE_COLORS,
  ReportPieCategoryLegend,
} from "./report-pie-chart";

interface SalesReportProps {
  startDate: string;
  endDate: string;
  branchId?: string;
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

function reportPiePeriodLabel(startDate: string, endDate: string): string {
  if (!startDate && !endDate) return "All time";
  return `${startDate ? formatDate(startDate) : "Start"} – ${endDate ? formatDate(endDate) : "End"}`;
}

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

export function SalesReport({
  startDate,
  endDate,
  branchId,
}: SalesReportProps) {
  const formatCurrency = useCurrency();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(
    async (options?: { useCookieOnly?: boolean }) => {
      if (!branchId) return;
      setLoading(true);
      setError(null);
      const result = await fetchReportData(
        "sales",
        startDate,
        endDate,
        branchId,
        options
      );
      if (result.ok) {
        setData(result.data);
      } else {
        setData(null);
        setError(result.error);
      }
      setLoading(false);
    },
    [startDate, endDate, branchId]
  );

  useEffect(() => {
    if (!branchId) return;
    void fetchData();
  }, [startDate, endDate, branchId, fetchData]);

  useActiveBranchChangedRefetch(fetchData);

  if (loading) {
    return (
      <div className="space-y-4">
        <FinancialOverviewSkeleton
          showCostMetrics={false}
          includeAverageOrder
        />
        <ReportPageSkeleton
          summaryCards={0}
          chartCards={2}
          tables={[{ columns: 3, rows: 8 }]}
        />
      </div>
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
  const categorySales = data.categorySales ?? [];
  const topProducts = data.topProducts ?? [];
  const drawerCash = (data.drawerCash ?? null) as DrawerCashSummary | null;
  const fullPaymentOrders = Number(summary.fullPaymentOrders ?? 0);
  const installmentOrders = Number(summary.installmentOrders ?? 0);
  const piePeriodLabel = reportPiePeriodLabel(startDate, endDate);

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className={reportSalesMetricGridClass}>
        <ReportMetricCard
          className="[grid-area:rev]"
          title="Total Revenue"
          icon={DollarSign}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
          description="Full payment + Installment"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(summary.totalRevenue)}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          className="[grid-area:orders]"
          title="Total Orders"
          icon={ShoppingCart}
          iconClassName="bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
        >
          <div className={reportMetricValueClass}>{summary.totalOrders}</div>
          <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
            Full payment {fullPaymentOrders.toLocaleString()} · Installment{" "}
            {installmentOrders.toLocaleString()}
          </p>
        </ReportMetricCard>
        <ReportMetricCard
          className="[grid-area:aov]"
          title="Average Order Value"
          icon={BadgePercent}
          iconClassName="bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-300"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(summary.averageOrderValue)}
          </div>
        </ReportMetricCard>
        <CashDrawerCard
          className="[grid-area:drawer]"
          title="Cash received"
          fullPayments={drawerCash?.fullPayments ?? 0}
          installmentSales={drawerCash?.installmentSales ?? 0}
          duesCollected={drawerCash?.duesCollected ?? 0}
          methods={drawerCash?.methods ?? []}
          showInstallmentSources={Boolean(drawerCash?.includeInstallments)}
        />
      </div>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="bg-card">
          <CardHeader className="space-y-1">
            <CardTitle>Sales by Category</CardTitle>
            <p className="text-[0.65rem] font-normal leading-none text-muted-foreground">
              {piePeriodLabel}
            </p>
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
                variant="side"
                chart={
                  <ResponsiveContainer
                    width="100%"
                    height={REPORT_CHART_HEIGHT}
                  >
                    <PieChart>
                      <Pie
                        data={categorySales}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        outerRadius={REPORT_PIE_OUTER_RADIUS}
                        innerRadius={REPORT_PIE_INNER_RADIUS}
                        fill="hsl(25, 95%, 53%)"
                        dataKey="value"
                        paddingAngle={2}
                      >
                        {categorySales.map((entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={
                              REPORT_PIE_COLORS[
                                index % REPORT_PIE_COLORS.length
                              ]
                            }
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
