"use client";

import { useState, useEffect, useCallback } from "react";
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
import { useCurrency } from "@/hooks/useCurrency";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import {
  AlertTriangle,
  Archive,
  Boxes,
  Camera,
  CheckCircle2,
  LayoutGrid,
  Package,
  Receipt,
  Tags,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ReportPageSkeleton } from "@/components/ui/table-skeletons";
import { ReportMetricCard, reportMetricValueClass } from "./ReportMetricCard";
import {
  PieChartLegendLayout,
  REPORT_PIE_COLORS,
  ReportPieCategoryLegend,
  ReportPieTooltip,
} from "./report-pie-chart";
import {
  REPORT_CHART_HEIGHT,
  REPORT_CHART_ANGLED_XAXIS_HEIGHT,
  REPORT_PIE_INNER_RADIUS,
  REPORT_PIE_OUTER_RADIUS,
  reportInventoryMetricGridClass,
} from "@/lib/reports-chart";
import { TakeSnapshotDialog } from "@/app/(dashboard)/snapshots/components/TakeSnapshotDialog";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { fetchReportData } from "./report-fetch";
import { ReportLoadError } from "./ReportLoadError";
import { useActiveBranchChangedRefetch } from "@/hooks/useActiveBranchChangedRefetch";

interface InventoryReportProps {
  startDate: string;
  endDate: string;
  branchId?: string;
}

export function InventoryReport({
  startDate,
  endDate,
  branchId,
}: InventoryReportProps) {
  const { data: session } = useSession();
  const formatCurrency = useCurrency();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canCreateSnapshot =
    session?.user?.permissions &&
    (hasPermission(session.user.permissions, Permission.FULL_ACCESS) ||
      hasPermission(
        session.user.permissions,
        Permission.CREATE_INVENTORY_SNAPSHOT
      ));

  const fetchData = useCallback(
    async (options?: { useCookieOnly?: boolean }) => {
      if (!branchId) return;
      setLoading(true);
      setError(null);
      const result = await fetchReportData(
        "inventory",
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
    [branchId, endDate, startDate]
  );

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useActiveBranchChangedRefetch(fetchData);

  if (loading) {
    return (
      <ReportPageSkeleton
        summaryCards={10}
        summaryGridClassName="grid-cols-2 sm:grid-cols-5"
        chartCards={2}
        tables={[
          { columns: 5, rows: 8 },
          { columns: 3, rows: 8 },
        ]}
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
  const showCostMetrics = data.canViewProductCost === true;
  const isStockProfit =
    showCostMetrics &&
    summary.totalStockProfit != null &&
    summary.totalStockProfit >= 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Figures reflect current stock on hand, not sales in the selected date
          range.
          {!showCostMetrics && (
            <>
              {" "}
              Cost and profit require{" "}
              <span className="font-medium text-foreground">
                VIEW_PRODUCT_COST
              </span>{" "}
              permission.
            </>
          )}
        </p>
        {canCreateSnapshot && (
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <TakeSnapshotDialog>
              <Button variant="outline" className="w-full sm:w-auto">
                <Camera className="mr-2 h-4 w-4" />
                Take snapshot
              </Button>
            </TakeSnapshotDialog>
            <Button variant="ghost" asChild className="w-full sm:w-auto">
              <Link href="/snapshots">View snapshots</Link>
            </Button>
          </div>
        )}
      </div>
      {/* Summary Cards */}
      <div className={reportInventoryMetricGridClass}>
        <ReportMetricCard
          title="Total Products"
          icon={Package}
          iconClassName="bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
        >
          <div className={reportMetricValueClass}>
            {summary.totalProducts}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Total Categories"
          icon={LayoutGrid}
          iconClassName="bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
        >
          <div className={reportMetricValueClass}>
            {summary.totalCategories ?? 0}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Total Brands"
          icon={Tags}
          iconClassName="bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
        >
          <div className={reportMetricValueClass}>
            {summary.totalBrands ?? 0}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="In Stock"
          icon={CheckCircle2}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
        >
          <div
            className={cn(
              reportMetricValueClass,
              "text-emerald-700 dark:text-emerald-300",
            )}
          >
            {summary.inStockCount ?? 0}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Low Stock"
          icon={AlertTriangle}
          iconClassName="bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300"
        >
          <div
            className={cn(
              reportMetricValueClass,
              "text-amber-700 dark:text-amber-400",
            )}
          >
            {summary.lowStockCount}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Out of Stock"
          icon={Archive}
          iconClassName="bg-red-500/15 text-red-700 dark:bg-red-500/25 dark:text-red-300"
        >
          <div
            className={cn(
              reportMetricValueClass,
              "text-red-600 dark:text-red-400",
            )}
          >
            {summary.outOfStockCount}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Stock on Hand"
          icon={Boxes}
          iconClassName="bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
        >
          <div className={reportMetricValueClass}>
            {summary.totalStockOnHand?.toLocaleString() ?? 0}
          </div>
        </ReportMetricCard>
        <ReportMetricCard
          title="Stock on Hand Value"
          icon={Wallet}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(summary.totalStockValue)}
          </div>
        </ReportMetricCard>
        {showCostMetrics && (
          <>
            <ReportMetricCard
              title="Stock on Hand Cost"
              icon={Receipt}
              iconClassName="bg-rose-500/15 text-rose-700 dark:bg-rose-500/25 dark:text-rose-300"
            >
              <div className={reportMetricValueClass}>
                {formatCurrency(summary.totalStockCost ?? 0)}
              </div>
            </ReportMetricCard>
            <ReportMetricCard
              title="Stock on Hand Profit"
              icon={TrendingUp}
              iconClassName={
                isStockProfit
                  ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
                  : "bg-red-500/15 text-red-700 dark:bg-red-500/25 dark:text-red-300"
              }
            >
              <div
                className={cn(
                  reportMetricValueClass,
                  isStockProfit
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-red-600 dark:text-red-400",
                )}
              >
                {formatCurrency(summary.totalStockProfit ?? 0)}
              </div>
            </ReportMetricCard>
          </>
        )}
      </div>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Inventory by Category</CardTitle>
          </CardHeader>
          <CardContent>
            {!data.categoryBreakdown || data.categoryBreakdown.length === 0 ? (
              <div
                className="flex items-center justify-center text-muted-foreground"
                style={{ height: REPORT_CHART_HEIGHT }}
              >
                No category data available
              </div>
            ) : (
              <PieChartLegendLayout
                chart={
                  <ResponsiveContainer width="100%" height={REPORT_CHART_HEIGHT}>
                    <PieChart>
                      <Pie
                        data={data.categoryBreakdown}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={(entry: { category: string; value: number }) => {
                          const total = data.categoryBreakdown.reduce(
                            (sum: number, item: { value: number }) =>
                              sum + item.value,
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
                        nameKey="category"
                        paddingAngle={2}
                      >
                        {data.categoryBreakdown.map(
                          (_entry: { category: string }, index: number) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={
                                REPORT_PIE_COLORS[index % REPORT_PIE_COLORS.length]
                              }
                            />
                          ),
                        )}
                      </Pie>
                      <Tooltip
                        content={
                          <ReportPieTooltip
                            formatValue={formatCurrency}
                            showProductCount
                          />
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                }
                legend={
                  <ReportPieCategoryLegend
                    items={data.categoryBreakdown}
                    formatValue={formatCurrency}
                    showProductCount
                  />
                }
              />
            )}
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader>
            <CardTitle>Most Sold Products</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={REPORT_CHART_HEIGHT}>
              <BarChart data={data.mostSoldProducts.slice(0, 10)}>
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
                  }}
                />
                <Bar
                  dataKey="quantity"
                  fill="hsl(25, 95%, 53%)"
                  name="Quantity Sold"
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Low Stock Alert */}
      {data.lowStockItems.length > 0 && (
        <Card className="bg-card border-yellow-500">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
              Low Stock Alert
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Current Stock</TableHead>
                  <TableHead>Minimum Stock</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.lowStockItems.map((item: any) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell>{item.category}</TableCell>
                    <TableCell>{item.stock}</TableCell>
                    <TableCell>{item.minStock}</TableCell>
                    <TableCell>
                      <span className="text-yellow-600 font-medium">
                        {item.stock === 0 ? "Out of Stock" : "Low Stock"}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Most Sold Products Table */}
      <Card className="bg-card">
        <CardHeader>
          <CardTitle>Most Sold Products</CardTitle>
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
              {data.mostSoldProducts.slice(0, 10).map((product: any) => (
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
