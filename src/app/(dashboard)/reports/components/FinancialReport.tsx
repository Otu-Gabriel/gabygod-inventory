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
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useCurrency } from "@/hooks/useCurrency";
import { cn } from "@/lib/utils";
import { ReportPageSkeleton } from "@/components/ui/table-skeletons";
import { REPORT_CHART_HEIGHT, reportMetricGridClass } from "@/lib/reports-chart";
import {
  Banknote,
  CircleDollarSign,
  DollarSign,
  Hourglass,
  Percent,
  Receipt,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { ReportMetricCard, reportMetricValueClass } from "./ReportMetricCard";
import { fetchReportData } from "./report-fetch";
import { ReportLoadError } from "./ReportLoadError";

interface FinancialReportProps {
  startDate: string;
  endDate: string;
}

function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toFixed(2)}%`;
}

export function FinancialReport({ startDate, endDate }: FinancialReportProps) {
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
    const result = await fetchReportData("financial", startDate, endDate);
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
        summaryCards={8}
        summaryGridClassName="grid-cols-2 lg:grid-cols-4"
        chartCards={2}
        tables={[{ columns: 5, rows: 8 }]}
      />
    );
  }

  if (error) {
    return <ReportLoadError message={error} />;
  }

  if (!data?.summary) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-muted-foreground">No data available</p>
        </CardContent>
      </Card>
    );
  }

  const summary = data.summary;
  const monthlyBreakdown = data.monthlyBreakdown ?? [];
  const showCostMetrics = data.canViewProductCost === true;
  const grossProfit = summary.grossProfit ?? 0;
  const profitMargin = summary.profitMargin ?? 0;
  const isProfit = showCostMetrics && grossProfit >= 0;
  const installmentStats = summary.installmentStats ?? {
    totalInstallmentAmount: 0,
    totalInstallmentPaid: 0,
    totalInstallmentOutstanding: 0,
    installmentCount: 0,
  };
  const installmentOrders = Number(installmentStats.installmentCount ?? 0);
  const installmentRevenue = Number(
    installmentStats.totalInstallmentAmount ?? 0
  );
  const fullPaymentOrders = Number(
    summary.fullPaymentOrders ??
      Math.max(0, (summary.totalOrders ?? 0) - installmentOrders)
  );
  const fullPaymentRevenue = Number(
    summary.fullPaymentRevenue ??
      Math.max(0, (summary.totalRevenue ?? 0) - installmentRevenue)
  );

  return (
    <div className="space-y-4">
      {!showCostMetrics && (
        <p className="text-sm text-muted-foreground rounded-lg border bg-muted/30 px-4 py-3">
          Revenue is the full contract total. Cost, gross profit, and margin
          require the{" "}
          <span className="font-medium text-foreground">VIEW_PRODUCT_COST</span>{" "}
          permission. Receivable and collected are cash against installment
          contracts, not a second revenue figure.
        </p>
      )}
      {/* Summary Cards */}
      <div className={reportMetricGridClass}>
        <ReportMetricCard
          title="Total Revenue"
          icon={DollarSign}
          iconClassName="bg-amber-500/15 text-amber-800 dark:bg-amber-500/25 dark:text-amber-200"
          // description="Contract totals including installments"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(summary.totalRevenue)}
          </div>
          <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
            Sales {formatCurrency(fullPaymentRevenue)} · Installment{" "}
            {formatCurrency(installmentRevenue)}
          </p>
        </ReportMetricCard>
        {showCostMetrics && (
          <>
            <ReportMetricCard
              title="Total Cost"
              icon={Receipt}
              iconClassName="bg-rose-500/15 text-rose-700 dark:bg-rose-500/25 dark:text-rose-300"
            >
              <div className={reportMetricValueClass}>
                {formatCurrency(summary.totalCost)}
              </div>
            </ReportMetricCard>
            <ReportMetricCard
              title="Gross Profit"
              icon={Wallet}
              iconClassName={
                isProfit
                  ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
                  : "bg-red-500/15 text-red-700 dark:bg-red-500/25 dark:text-red-300"
              }
            >
              <div
                className={cn(
                  reportMetricValueClass,
                  isProfit
                    ? "text-green-600 dark:text-green-400"
                    : "text-red-600 dark:text-red-400",
                )}
              >
                {formatCurrency(grossProfit)}
              </div>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                {isProfit ? (
                  <TrendingUp
                    className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden
                  />
                ) : (
                  <TrendingDown
                    className="h-3.5 w-3.5 shrink-0 text-red-500 dark:text-red-400"
                    aria-hidden
                  />
                )}
                {isProfit ? "Above cost line" : "Below cost line"}
              </p>
            </ReportMetricCard>
            <ReportMetricCard
              title="Profit Margin"
              icon={Percent}
              iconClassName={
                isProfit
                  ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
                  : "bg-red-500/15 text-red-700 dark:bg-red-500/25 dark:text-red-300"
              }
            >
              <div
                className={cn(
                  reportMetricValueClass,
                  isProfit
                    ? "text-green-600 dark:text-green-400"
                    : "text-red-600 dark:text-red-400",
                )}
              >
                {formatPercent(profitMargin)}
              </div>
            </ReportMetricCard>
          </>
        )}
        <ReportMetricCard
          title="Total Orders"
          icon={ShoppingCart}
          iconClassName="bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
        >
          <div className={reportMetricValueClass}>
            {(summary.totalOrders ?? 0).toLocaleString()}
          </div>
          <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
            Sales {fullPaymentOrders.toLocaleString()} · Installment{" "}
            {installmentOrders.toLocaleString()}
          </p>
        </ReportMetricCard>
        <ReportMetricCard
          title="Installment Amount"
          icon={CircleDollarSign}
          iconClassName="bg-orange-500/15 text-orange-800 dark:bg-orange-500/25 dark:text-orange-200"
          description="Installment amount out of total revenue"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(installmentRevenue)}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Amount receivable"
          icon={Hourglass}
          iconClassName="bg-rose-500/15 text-rose-700 dark:bg-rose-500/25 dark:text-rose-300"
          description="Outstanding on installment sales"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(installmentStats.totalInstallmentOutstanding)}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Amount collected"
          icon={Banknote}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
          description="Down payments and later collections"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(installmentStats.totalInstallmentPaid)}
          </div>
        </ReportMetricCard>
      </div>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="bg-card">
          <CardHeader>
            <CardTitle>
              {showCostMetrics ? "Monthly Revenue & Cost" : "Monthly Revenue"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={REPORT_CHART_HEIGHT}>
              <LineChart data={monthlyBreakdown}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--muted))"
                />
                <XAxis
                  dataKey="month"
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
                  }}
                  formatter={(value: number) => formatCurrency(value)}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="hsl(25, 95%, 53%)"
                  strokeWidth={2}
                  name="Revenue"
                />
                {showCostMetrics && (
                  <Line
                    type="monotone"
                    dataKey="cost"
                    stroke="hsl(0, 84%, 60%)"
                    strokeWidth={2}
                    name="Cost"
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {showCostMetrics && (
          <Card className="bg-card">
            <CardHeader>
              <CardTitle>Monthly Profit</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={REPORT_CHART_HEIGHT}>
                <BarChart data={monthlyBreakdown}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--muted))"
                  />
                  <XAxis
                    dataKey="month"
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
                    }}
                    formatter={(value: number) => formatCurrency(value)}
                  />
                  <Bar dataKey="profit" name="Profit">
                    {monthlyBreakdown.map((entry: any, index: number) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          entry.profit >= 0
                            ? "hsl(142, 76%, 36%)"
                            : "hsl(0, 84%, 60%)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Monthly Breakdown Table */}
      <Card className="bg-card">
        <CardHeader>
          <CardTitle>Monthly Financial Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead>Revenue</TableHead>
                {showCostMetrics && (
                  <>
                    <TableHead>Cost</TableHead>
                    <TableHead>Profit</TableHead>
                    <TableHead>Margin</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {monthlyBreakdown.map((month: any) => (
                <TableRow key={month.month}>
                  <TableCell className="font-medium">{month.month}</TableCell>
                  <TableCell>{formatCurrency(month.revenue)}</TableCell>
                  {showCostMetrics && (
                    <>
                      <TableCell>{formatCurrency(month.cost)}</TableCell>
                      <TableCell
                        className={
                          month.profit >= 0
                            ? "text-green-600 font-medium"
                            : "text-red-600 font-medium"
                        }
                      >
                        {formatCurrency(month.profit)}
                      </TableCell>
                      <TableCell
                        className={
                          month.margin >= 0
                            ? "text-green-600 font-medium"
                            : "text-red-600 font-medium"
                        }
                      >
                        {formatPercent(month.margin)}
                      </TableCell>
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
