"use client";

import {
  Percent,
  Receipt,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  MixDonutCard,
  mixDonutChartBoxClass,
  mixDonutMinHeightClass,
} from "@/components/charts/mix-donut-card";
import { cn } from "@/lib/utils";
import type { FinancialSnapshotSummary } from "@/lib/report-snapshot";
import { ReportMetricCard, reportMetricValueClass } from "./ReportMetricCard";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
} from "@/lib/dashboard-card";

const SALES_SLICE_COLOR = "hsl(25, 95%, 53%)";
const INSTALLMENT_SLICE_COLOR = "hsl(199, 55%, 38%)";
const COLLECTED_SLICE_COLOR = "hsl(142, 65%, 42%)";
const RECEIVABLE_SLICE_COLOR = "hsl(0, 72%, 51%)";

interface FinancialOverviewCardsProps {
  summary: FinancialSnapshotSummary;
  showCostMetrics: boolean;
  formatCurrency: (value: number) => string;
}

function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toFixed(2)}%`;
}

function financialOverviewGridClass(showCostMetrics: boolean) {
  return showCostMetrics
    ? "grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4 md:grid-rows-2 [grid-template-areas:'rev_rev'_'cost_orders'_'profit_margin'_'inst_inst'] md:[grid-template-areas:'rev_cost_orders_inst'_'rev_profit_margin_inst']"
    : "grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4 md:grid-rows-2 [grid-template-areas:'rev_rev'_'orders_orders'_'inst_inst'] md:[grid-template-areas:'rev_orders_orders_inst'_'rev_orders_orders_inst']";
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
}: {
  showCostMetrics?: boolean;
}) {
  return (
    <div className={financialOverviewGridClass(showCostMetrics)} aria-hidden>
      <MixDonutSkeleton className="[grid-area:rev]" />
      {showCostMetrics ? (
        <MetricSkeleton className="[grid-area:cost]" />
      ) : null}
      <MetricSkeleton className="[grid-area:orders]" />
      {showCostMetrics ? (
        <>
          <MetricSkeleton className="[grid-area:profit]" />
          <MetricSkeleton className="[grid-area:margin]" />
        </>
      ) : null}
      <MixDonutSkeleton className="[grid-area:inst]" />
    </div>
  );
}

export function FinancialOverviewCards({
  summary,
  showCostMetrics,
  formatCurrency,
}: FinancialOverviewCardsProps) {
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
  const collected = Number(installmentStats.totalInstallmentPaid ?? 0);
  const receivable = Number(installmentStats.totalInstallmentOutstanding ?? 0);

  return (
    <div className={financialOverviewGridClass(showCostMetrics)}>
      <MixDonutCard
        className="[grid-area:rev]"
        title="Total Revenue"
        total={summary.totalRevenue}
        subtitle="Sales vs installment contract totals"
        formatValue={formatCurrency}
        emptyLabel="No revenue in this period"
        slices={[
          {
            key: "sales",
            label: "Sales",
            amount: fullPaymentRevenue,
            color: SALES_SLICE_COLOR,
          },
          {
            key: "installment",
            label: "Installment",
            amount: installmentRevenue,
            color: INSTALLMENT_SLICE_COLOR,
          },
        ]}
      />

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
        <>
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
              {isProfit ? "Above cost line" : "Below cost line"}
            </p>
          </ReportMetricCard>
          <ReportMetricCard
            className="[grid-area:margin]"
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
                  : "text-red-600 dark:text-red-400"
              )}
            >
              {formatPercent(profitMargin)}
            </div>
          </ReportMetricCard>
        </>
      ) : null}

      <MixDonutCard
        className="[grid-area:inst]"
        title="Total Installment"
        total={installmentRevenue}
        subtitle="Collected vs still receivable"
        formatValue={formatCurrency}
        emptyLabel="No installment contracts in this period"
        slices={[
          {
            key: "collected",
            label: "Collected",
            amount: collected,
            color: COLLECTED_SLICE_COLOR,
          },
          {
            key: "receivable",
            label: "Receivable",
            amount: receivable,
            color: RECEIVABLE_SLICE_COLOR,
          },
        ]}
      />
    </div>
  );
}
