"use client";

import {
  AlertTriangle,
  Archive,
  Boxes,
  CheckCircle2,
  LayoutGrid,
  Package,
  Receipt,
  Tags,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ReportMetricCard, reportMetricValueClass } from "@/app/(dashboard)/reports/components/ReportMetricCard";
import { reportInventoryMetricGridClass } from "@/lib/reports-chart";
import type { InventorySnapshotSummary } from "@/lib/inventory-snapshot";

interface SnapshotSummaryCardsProps {
  summary: InventorySnapshotSummary;
  includeCost: boolean;
  formatCurrency: (value: number) => string;
}

export function SnapshotSummaryCards({
  summary,
  includeCost,
  formatCurrency,
}: SnapshotSummaryCardsProps) {
  const isStockProfit =
    includeCost &&
    summary.totalStockProfit != null &&
    summary.totalStockProfit >= 0;

  return (
    <div className={reportInventoryMetricGridClass}>
      <ReportMetricCard
        title="Total Products"
        icon={Package}
        iconClassName="bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
      >
        <div className={reportMetricValueClass}>{summary.totalProducts}</div>
      </ReportMetricCard>
      <ReportMetricCard
        title="Total Categories"
        icon={LayoutGrid}
        iconClassName="bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
      >
        <div className={reportMetricValueClass}>{summary.totalCategories}</div>
      </ReportMetricCard>
      <ReportMetricCard
        title="Total Brands"
        icon={Tags}
        iconClassName="bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300"
      >
        <div className={reportMetricValueClass}>{summary.totalBrands}</div>
      </ReportMetricCard>
      <ReportMetricCard
        title="In Stock"
        icon={CheckCircle2}
        iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
      >
        <div
          className={cn(
            reportMetricValueClass,
            "text-emerald-700 dark:text-emerald-300"
          )}
        >
          {summary.inStockCount}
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
            "text-amber-700 dark:text-amber-400"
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
            "text-red-600 dark:text-red-400"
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
          {summary.totalStockOnHand.toLocaleString()}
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
      {includeCost && (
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
                  : "text-red-600 dark:text-red-400"
              )}
            >
              {formatCurrency(summary.totalStockProfit ?? 0)}
            </div>
          </ReportMetricCard>
        </>
      )}
    </div>
  );
}
