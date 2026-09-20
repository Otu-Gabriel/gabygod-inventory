"use client";

import {
  BadgePercent,
  Banknote,
  CircleDollarSign,
  CreditCard,
  DollarSign,
  Hourglass,
  Percent,
  Receipt,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ReportMetricCard,
  reportMetricValueClass,
} from "@/app/(dashboard)/reports/components/ReportMetricCard";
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
  const isProfit =
    showCostMetrics && (financialSummary.grossProfit ?? 0) >= 0;
  const hasRevenueMix =
    salesSummary.fullPaymentRevenue != null ||
    salesSummary.installmentRevenue != null;
  const installmentStats = financialSummary.installmentStats;
  const installmentOrders = installmentStats?.installmentCount ?? 0;
  const installmentRevenue = installmentStats?.totalInstallmentAmount ?? 0;
  const fullPaymentOrders =
    salesSummary.fullPaymentOrders ??
    Math.max(0, salesSummary.totalOrders - installmentOrders);
  const fullPaymentRevenue =
    financialSummary.fullPaymentRevenue ??
    Math.max(0, financialSummary.totalRevenue - installmentRevenue);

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
        <div className={reportMetricGridClass}>
          <ReportMetricCard
            title="Total Revenue"
            icon={DollarSign}
            iconClassName="bg-amber-500/15 text-amber-800 dark:bg-amber-500/25 dark:text-amber-200"
          >
            <div className={reportMetricValueClass}>
              {formatCurrency(financialSummary.totalRevenue)}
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
                  {formatCurrency(financialSummary.totalCost ?? 0)}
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
                      : "text-red-600 dark:text-red-400"
                  )}
                >
                  {formatCurrency(financialSummary.grossProfit ?? 0)}
                </div>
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
                      : "text-red-600 dark:text-red-400"
                  )}
                >
                  {(financialSummary.profitMargin ?? 0).toFixed(2)}%
                </div>
              </ReportMetricCard>
            </>
          )}
          {installmentStats ? (
            <>
              <ReportMetricCard
                title="Total Orders"
                icon={ShoppingCart}
                iconClassName="bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
              >
                <div className={reportMetricValueClass}>
                  {(financialSummary.totalOrders ?? salesSummary.totalOrders).toLocaleString()}
                </div>
                <p className="mt-1 text-[0.6rem] leading-snug text-muted-foreground sm:text-[0.65rem]">
                  Sales {fullPaymentOrders.toLocaleString()} · Installment{" "}
                  {installmentOrders.toLocaleString()}
                </p>
              </ReportMetricCard>
              <ReportMetricCard
                title="Amount remaining"
                icon={CircleDollarSign}
                iconClassName="bg-orange-500/15 text-orange-800 dark:bg-orange-500/25 dark:text-orange-200"
              >
                <div className={reportMetricValueClass}>
                  {formatCurrency(installmentRevenue)}
                </div>
              </ReportMetricCard>
              <ReportMetricCard
                title="Amount receivable"
                icon={Hourglass}
                iconClassName="bg-rose-500/15 text-rose-700 dark:bg-rose-500/25 dark:text-rose-300"
              >
                <div className={reportMetricValueClass}>
                  {formatCurrency(installmentStats.totalInstallmentOutstanding)}
                </div>
              </ReportMetricCard>
              <ReportMetricCard
                title="Amount collected"
                icon={Banknote}
                iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
              >
                <div className={reportMetricValueClass}>
                  {formatCurrency(installmentStats.totalInstallmentPaid)}
                </div>
              </ReportMetricCard>
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}
