"use client";

import {
  BadgePercent,
  Banknote,
  CreditCard,
  DollarSign,
  ShoppingCart,
} from "lucide-react";
import {
  ReportMetricCard,
  reportMetricValueClass,
} from "@/app/(dashboard)/reports/components/ReportMetricCard";
import { FinancialOverviewCards } from "@/app/(dashboard)/reports/components/FinancialOverviewCards";
import { reportMetricGridClass } from "@/lib/reports-chart";
import type {
  FinancialSnapshotSummary,
  SalesSnapshotSummary,
} from "@/lib/report-snapshot";

interface CombinedSnapshotSummaryCardsProps {
  salesSummary: SalesSnapshotSummary;
  financialSummary: FinancialSnapshotSummary;
  includeCost: boolean;
  formatCurrency: (value: number) => string;
}

export function CombinedSnapshotSummaryCards({
  salesSummary,
  financialSummary,
  includeCost,
  formatCurrency,
}: CombinedSnapshotSummaryCardsProps) {
  const showCostMetrics = includeCost && financialSummary.totalCost != null;
  const hasRevenueMix =
    salesSummary.fullPaymentRevenue != null ||
    salesSummary.installmentRevenue != null;
  const installmentStats = financialSummary.installmentStats;
  const installmentOrders = installmentStats?.installmentCount ?? 0;
  const fullPaymentOrders =
    salesSummary.fullPaymentOrders ??
    Math.max(0, salesSummary.totalOrders - installmentOrders);

  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-sm font-semibold text-foreground">Sales</h2>
        <div className={reportMetricGridClass}>
          <ReportMetricCard
            title="Total Revenue"
            icon={DollarSign}
            iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
          >
            <div className={reportMetricValueClass}>
              {formatCurrency(salesSummary.totalRevenue)}
            </div>
          </ReportMetricCard>
          <ReportMetricCard
            title="Total Orders"
            icon={ShoppingCart}
            iconClassName="bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
          >
            <div className={reportMetricValueClass}>
              {salesSummary.totalOrders}
            </div>
            {hasRevenueMix ? (
              <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
                Full payment {fullPaymentOrders.toLocaleString()} · Installment{" "}
                {(salesSummary.installmentOrders ?? installmentOrders).toLocaleString()}
              </p>
            ) : null}
          </ReportMetricCard>
          <ReportMetricCard
            title="Average Order Value"
            icon={BadgePercent}
            iconClassName="bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-300"
          >
            <div className={reportMetricValueClass}>
              {formatCurrency(salesSummary.averageOrderValue)}
            </div>
          </ReportMetricCard>
          {hasRevenueMix ? (
            <>
              <ReportMetricCard
                title="Full payment"
                icon={Banknote}
                iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
              >
                <div className={reportMetricValueClass}>
                  {formatCurrency(salesSummary.fullPaymentRevenue ?? 0)}
                </div>
              </ReportMetricCard>
              <ReportMetricCard
                title="Installment"
                icon={CreditCard}
                iconClassName="bg-amber-500/15 text-amber-800 dark:bg-amber-500/25 dark:text-amber-200"
              >
                <div className={reportMetricValueClass}>
                  {formatCurrency(salesSummary.installmentRevenue ?? 0)}
                </div>
              </ReportMetricCard>
            </>
          ) : null}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-foreground">Financial</h2>
        <FinancialOverviewCards
          summary={{
            ...financialSummary,
            totalOrders:
              financialSummary.totalOrders ?? salesSummary.totalOrders,
            fullPaymentOrders:
              financialSummary.fullPaymentOrders ?? fullPaymentOrders,
          }}
          showCostMetrics={showCostMetrics}
          formatCurrency={formatCurrency}
          showExpenseMetrics={
            showCostMetrics && financialSummary.totalExpenses != null
          }
        />
      </section>
    </div>
  );
}
