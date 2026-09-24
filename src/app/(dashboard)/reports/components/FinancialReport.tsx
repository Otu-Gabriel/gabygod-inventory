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
import { ReportPageSkeleton } from "@/components/ui/table-skeletons";
import { REPORT_CHART_HEIGHT } from "@/lib/reports-chart";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionCardTitleClass,
  dashboardSectionChartContentClass,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import { fetchReportData } from "./report-fetch";
import { ReportLoadError } from "./ReportLoadError";
import {
  FinancialOverviewCards,
  FinancialOverviewSkeleton,
} from "./FinancialOverviewCards";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";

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
  const { data: session, status: sessionStatus } = useSession();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const canViewCost = Boolean(
    session?.user?.permissions &&
      hasPermission(session.user.permissions, Permission.VIEW_PRODUCT_COST)
  );
  const skeletonShowCost =
    sessionStatus === "loading" ? true : canViewCost;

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
      <div className="space-y-4">
        <FinancialOverviewSkeleton showCostMetrics={skeletonShowCost} />
        <ReportPageSkeleton
          summaryCards={0}
          chartCards={skeletonShowCost ? 2 : 1}
          tables={[{ columns: skeletonShowCost ? 5 : 2, rows: 8 }]}
        />
      </div>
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

  return (
    <div className="space-y-4">
      {!showCostMetrics && (
        <p className="text-sm text-muted-foreground rounded-lg border bg-muted/30 px-4 py-3">
          Revenue is the full contract total. Cost, gross profit, and margin
          require the{" "}
          <span className="font-medium text-foreground">VIEW_PRODUCT_COST</span>{" "}
          permission. Cash in drawer is collections in the period, not extra
          booked revenue.
        </p>
      )}
      <FinancialOverviewCards
        summary={summary}
        showCostMetrics={showCostMetrics}
        formatCurrency={formatCurrency}
        drawerCash={data.drawerCash}
      />

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className={dashboardSectionCardClass}>
          <CardHeader className={dashboardSectionCardHeaderClass}>
            <CardTitle className={dashboardSectionCardTitleClass}>
              {showCostMetrics ? "Monthly Revenue & Cost" : "Monthly Revenue"}
            </CardTitle>
          </CardHeader>
          <CardContent className={dashboardSectionChartContentClass}>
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
          <Card className={dashboardSectionCardClass}>
            <CardHeader className={dashboardSectionCardHeaderClass}>
              <CardTitle className={dashboardSectionCardTitleClass}>
                Monthly Profit
              </CardTitle>
            </CardHeader>
            <CardContent className={dashboardSectionChartContentClass}>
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
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderPadding}>
          <CardTitle className={dashboardSectionCardTitleClass}>
            Monthly Financial Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent className={dashboardSectionTableContentClass}>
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
