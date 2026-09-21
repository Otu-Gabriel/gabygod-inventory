"use client";

import {
  BadgePercent,
  DollarSign,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { MixDonutCard } from "@/components/charts/mix-donut-card";
import { useCurrency } from "@/hooks/useCurrency";
import { cn } from "@/lib/utils";
import { StatCard } from "./StatsCards";

export type DashboardPaymentMixRow = {
  method: string;
  label: string;
  amount: number;
};

interface DashboardOverviewProps {
  stats: {
    totalRevenue: number;
    totalOrders: number;
    averagePrice: number;
    revenueChange: number;
    ordersChange: number;
    averagePriceChange: number;
  };
  adminProfit?: {
    todayProfit: number;
    profitChange: number;
  };
  salesMix: DashboardPaymentMixRow[];
  installmentCash?: {
    total: number;
    downPayments: number;
    collections: number;
    methods: DashboardPaymentMixRow[];
  } | null;
}

const iconSm = "h-3 w-3";

const METHOD_COLORS: Record<string, string> = {
  cash: "hsl(142, 65%, 42%)",
  mobile_money: "hsl(38, 92%, 50%)",
  bank_transfer: "hsl(199, 55%, 38%)",
  card: "hsl(25, 95%, 53%)",
  other: "hsl(220, 10%, 55%)",
};

const FALLBACK_COLORS = [
  "hsl(38, 92%, 50%)",
  "hsl(211, 90%, 48%)",
  "hsl(25, 95%, 53%)",
  "hsl(142, 65%, 42%)",
  "hsl(220, 10%, 55%)",
];

function methodColor(method: string, index: number) {
  return METHOD_COLORS[method] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

function mixSlices(rows: DashboardPaymentMixRow[]) {
  return rows.map((row, index) => ({
    key: row.method,
    label: row.label,
    amount: row.amount,
    color: methodColor(row.method, index),
  }));
}

export function DashboardOverview({
  stats,
  adminProfit,
  salesMix,
  installmentCash,
}: DashboardOverviewProps) {
  const formatCurrency = useCurrency();
  const hasProfit = Boolean(adminProfit);
  const hasInstallment = Boolean(installmentCash);
  const salesTotal = salesMix.reduce((sum, row) => sum + row.amount, 0);

  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4 md:grid-rows-2",
        hasProfit && hasInstallment
          ? "[grid-template-areas:'rev_orders'_'aov_profit'_'sales_sales'_'inst_inst'] md:[grid-template-areas:'rev_orders_sales_inst'_'aov_profit_sales_inst']"
          : !hasProfit && hasInstallment
            ? "[grid-template-areas:'rev_orders'_'aov_aov'_'sales_sales'_'inst_inst'] md:[grid-template-areas:'rev_orders_sales_inst'_'aov_aov_sales_inst']"
            : hasProfit && !hasInstallment
              ? "[grid-template-areas:'rev_orders'_'aov_profit'_'sales_sales'] md:[grid-template-areas:'rev_orders_sales_sales'_'aov_profit_sales_sales']"
              : "[grid-template-areas:'rev_orders'_'aov_aov'_'sales_sales'] md:[grid-template-areas:'rev_orders_sales_sales'_'aov_aov_sales_sales']"
      )}
    >
      <StatCard
        className="h-full [grid-area:rev]"
        title="Today's Revenue"
        value={stats.totalRevenue}
        change={stats.revenueChange}
        isCurrency
        icon={<DollarSign className={iconSm} aria-hidden />}
        iconClassName="bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary"
      />
      <StatCard
        className="h-full [grid-area:orders]"
        title="Today's Orders"
        value={stats.totalOrders}
        change={stats.ordersChange}
        icon={<ShoppingCart className={iconSm} aria-hidden />}
        iconClassName="bg-sky-500/15 text-sky-600 dark:bg-sky-500/25 dark:text-sky-300"
      />
      <MixDonutCard
        className="[grid-area:sales]"
        title="Today's sales by method"
        total={salesTotal}
        subtitle="Cash from full-payment sales today"
        slices={mixSlices(salesMix)}
        emptyLabel="No full-payment collections today"
      />
      {installmentCash ? (
        <MixDonutCard
          className="[grid-area:inst]"
          title="Installment received today"
          total={installmentCash.total}
          subtitle={`Down ${formatCurrency(installmentCash.downPayments)} · Later ${formatCurrency(installmentCash.collections)}`}
          slices={mixSlices(installmentCash.methods)}
          emptyLabel="No installment cash today"
        />
      ) : null}
      <StatCard
        className="h-full [grid-area:aov]"
        title="Average Order Value"
        value={stats.averagePrice}
        change={stats.averagePriceChange}
        isCurrency
        icon={<BadgePercent className={iconSm} aria-hidden />}
        iconClassName="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300"
      />
      {adminProfit ? (
        <StatCard
          className="h-full [grid-area:profit]"
          title="Today's gross profit"
          value={adminProfit.todayProfit}
          change={adminProfit.profitChange}
          isCurrency
          icon={<Wallet className={iconSm} aria-hidden />}
          iconClassName="bg-violet-500/15 text-violet-700 dark:text-violet-400 dark:bg-violet-500/25"
        />
      ) : null}
    </div>
  );
}
