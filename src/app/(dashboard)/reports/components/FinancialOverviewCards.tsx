"use client";

import {
  Banknote,
  CircleDollarSign,
  Receipt,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Wallet,
  DollarSign,
} from "lucide-react";
import { CashDrawerCard } from "@/components/charts/cash-drawer-card";
import {
  mixDonutChartBoxClass,
  mixDonutMinHeightClass,
} from "@/components/charts/mix-donut-card";
import { cn } from "@/lib/utils";
import type { FinancialSnapshotSummary } from "@/lib/report-snapshot";
import type { DrawerCashSummary } from "@/lib/cash-drawer";
import { ReportMetricCard, reportMetricValueClass } from "./ReportMetricCard";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
} from "@/lib/dashboard-card";
import { reportSalesMetricGridClass } from "@/lib/reports-chart";

interface FinancialOverviewCardsProps {
  summary: FinancialSnapshotSummary;
  showCostMetrics: boolean;
  showExpenseMetrics?: boolean;
  formatCurrency: (value: number) => string;
  drawerCash?: DrawerCashSummary | null;
}

function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toFixed(2)}%`;
}

function financialOverviewGridClass(
  showCostMetrics: boolean,
  includeAverageOrder: boolean,
  showExpenseMetrics: boolean
) {
  if (includeAverageOrder) return reportSalesMetricGridClass;
  if (showCostMetrics && showExpenseMetrics) {
    return "grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4 md:grid-rows-3 [grid-template-areas:'rev_orders'_'cost_profit'_'exp_net'_'drawer_drawer'] md:[grid-template-areas:'rev_cost_drawer_drawer'_'orders_profit_drawer_drawer'_'exp_net_drawer_drawer']";
  }
  return showCostMetrics
    ? "grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4 md:grid-rows-2 [grid-template-areas:'rev_orders'_'cost_profit'_'drawer_drawer'] md:[grid-template-areas:'rev_cost_drawer_drawer'_'orders_profit_drawer_drawer']"
    : "grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4 md:grid-rows-2 [grid-template-areas:'rev_orders'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'rev_orders_drawer_drawer']";
}

function MixDonutSkeleton({ className }: { className?: string }) {
  return (
    <Card
      className={cn(
        dashboardKpiCardClass,
        mixDonutMinHeightClass,
        "h-full justify-between overflow-hidden",
        className
      )}
    >
      <CardHeader className={dashboardKpiCardHeaderClass}>
        <Skeleton className="h-3 w-24" />
      </CardHeader>
      <CardContent
        className={cn(
          dashboardKpiCardContentClass,
          "flex min-h-0 flex-1 flex-col"
        )}
      >
        <Skeleton className="h-5 w-28 sm:h-6" />
        <Skeleton className="mt-0.5 h-3 w-36" />
        <div className="mt-auto flex min-h-0 flex-1 items-center gap-2 pt-1">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="space-y-0.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="space-y-0.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-14" />
            </div>
          </div>
          <Skeleton className={cn(mixDonutChartBoxClass, "rounded-full")} />
        </div>
      </CardContent>
    </Card>
  );
}

function MetricSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("flex h-full min-w-0 flex-col bg-card", className)}>
      <CardHeader className={cn(dashboardKpiCardHeaderClass, "gap-1")}>
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-6 w-6 shrink-0 rounded-md" />
      </CardHeader>
      <CardContent className="px-2.5 pb-2 pt-0">
        <Skeleton className="h-4 w-24 sm:h-5" />
        <Skeleton className="mt-1 h-3 w-28" />
      </CardContent>
    </Card>
  );
}

export function FinancialOverviewSkeleton({
  showCostMetrics = true,
  includeAverageOrder = false,
  showExpenseMetrics = false,
}: {
  showCostMetrics?: boolean;
  includeAverageOrder?: boolean;
  showExpenseMetrics?: boolean;
}) {
  return (
    <div
      className={financialOverviewGridClass(
        showCostMetrics,
        includeAverageOrder,
        showExpenseMetrics
      )}
      aria-hidden
    >
      <MetricSkeleton className="[grid-area:rev]" />
      <MetricSkeleton className="[grid-area:orders]" />
      {includeAverageOrder ? (
        <MetricSkeleton className="[grid-area:aov]" />
      ) : null}
      {showCostMetrics && !includeAverageOrder ? (
        <>
          <MetricSkeleton className="[grid-area:cost]" />
          <MetricSkeleton className="[grid-area:profit]" />
        </>
      ) : null}
      {showExpenseMetrics && !includeAverageOrder ? (
        <>
          <MetricSkeleton className="[grid-area:exp]" />
          <MetricSkeleton className="[grid-area:net]" />
        </>
      ) : null}
      <MixDonutSkeleton className="[grid-area:drawer]" />
    </div>
  );
}

export function FinancialOverviewCards({
  summary,
  showCostMetrics,
  showExpenseMetrics = false,
  formatCurrency,
  drawerCash,
}: FinancialOverviewCardsProps) {
  const grossProfit = summary.grossProfit ?? 0;
  const profitMargin = summary.profitMargin ?? 0;
  const expenses = summary.totalExpenses ?? 0;
  const netProfit = summary.netProfit ?? 0;
  const netMargin = summary.netMargin ?? 0;
  const isProfit = showCostMetrics && grossProfit >= 0;
  const isNetProfit = showExpenseMetrics && netProfit >= 0;
  const installmentStats = summary.installmentStats ?? {
    totalInstallmentAmount: 0,
    totalInstallmentPaid: 0,
    totalInstallmentOutstanding: 0,
    installmentCount: 0,
  };
  const installmentOrders = Number(installmentStats.installmentCount ?? 0);
  const fullPaymentOrders = Number(
    summary.fullPaymentOrders ??
      Math.max(0, (summary.totalOrders ?? 0) - installmentOrders)
  );
  const includeInstallments = Boolean(drawerCash?.includeInstallments);

  return (
    <div className={financialOverviewGridClass(showCostMetrics, false, showExpenseMetrics)}>
      <ReportMetricCard
        className="[grid-area:rev]"
        title="Total Revenue"
        icon={DollarSign}
        iconClassName="bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
      >
        <div className={reportMetricValueClass}>
          {formatCurrency(summary.totalRevenue)}
        </div>
        <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
          Contract totals for the period
        </p>
      </ReportMetricCard>

      {showCostMetrics ? (
        <ReportMetricCard
          className="[grid-area:cost]"
          title="Total Cost"
          icon={Receipt}
          iconClassName="bg-rose-500/15 text-rose-700 dark:bg-rose-500/25 dark:text-rose-300"
        >
          <div className={reportMetricValueClass}>
            {formatCurrency(summary.totalCost ?? 0)}
          </div>
          <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
            Product cost (COGS)
          </p>
        </ReportMetricCard>
      ) : null}

      <ReportMetricCard
        className="[grid-area:orders]"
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

      {showCostMetrics ? (
        <ReportMetricCard
          className="[grid-area:profit]"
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
                : "text-red-600 dark:text-red-400"
            )}
          >
            {formatCurrency(grossProfit)}
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-[0.6rem] text-muted-foreground sm:text-[0.65rem]">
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
            {formatPercent(profitMargin)} gross margin
          </p>
        </ReportMetricCard>
      ) : null}

      {showExpenseMetrics ? (
        <>
          <ReportMetricCard
            className="[grid-area:exp]"
            title="Expenses"
            icon={Banknote}
            iconClassName="bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300"
          >
            <div className={reportMetricValueClass}>
              {formatCurrency(expenses)}
            </div>
            <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
              Operating costs in the period
            </p>
          </ReportMetricCard>
          <ReportMetricCard
            className="[grid-area:net]"
            title="Net Profit"
            icon={CircleDollarSign}
            iconClassName={
              isNetProfit
                ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
                : "bg-red-500/15 text-red-700 dark:bg-red-500/25 dark:text-red-300"
            }
          >
            <div
              className={cn(
                reportMetricValueClass,
                isNetProfit
                  ? "text-green-600 dark:text-green-400"
                  : "text-red-600 dark:text-red-400"
              )}
            >
              {formatCurrency(netProfit)}
            </div>
            <p className="mt-0.5 flex items-center gap-1 text-[0.6rem] text-muted-foreground sm:text-[0.65rem]">
              {isNetProfit ? (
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
              {formatPercent(netMargin)} net margin
            </p>
          </ReportMetricCard>
        </>
      ) : null}

      <CashDrawerCard
        className="[grid-area:drawer]"
        title="Cash in drawer"
        fullPayments={drawerCash?.fullPayments ?? 0}
        installmentSales={drawerCash?.installmentSales ?? 0}
        duesCollected={drawerCash?.duesCollected ?? 0}
        methods={drawerCash?.methods ?? []}
        showInstallmentSources={includeInstallments}
      />
    </div>
  );
}
