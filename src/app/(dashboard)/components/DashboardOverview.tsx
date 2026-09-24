"use client";

import {
  BadgePercent,
  Banknote,
  CircleDollarSign,
  DollarSign,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { MixDonutCard } from "@/components/charts/mix-donut-card";
import { cn, roundMoney } from "@/lib/utils";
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
  todayExpenses?: {
    total: number;
    change: number;
  };
  todayNet?: {
    total: number;
    change: number;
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

function combinePaymentMix(groups: DashboardPaymentMixRow[][]) {
  const combined = new Map<string, DashboardPaymentMixRow>();
  for (const group of groups) {
    for (const row of group) {
      const current = combined.get(row.method);
      if (current) {
        current.amount = roundMoney(current.amount + row.amount);
      } else {
        combined.set(row.method, {
          method: row.method,
          label: row.label,
          amount: roundMoney(row.amount),
        });
      }
    }
  }
  return Array.from(combined.values())
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

export function DashboardOverview({
  stats,
  adminProfit,
  todayExpenses,
  todayNet,
  salesMix,
  installmentCash,
}: DashboardOverviewProps) {
  const hasProfit = Boolean(adminProfit);
  const hasNet = Boolean(todayNet && todayExpenses);
  const fullPayments = roundMoney(
    salesMix.reduce((sum, row) => sum + row.amount, 0)
  );
  const installmentSales = installmentCash
    ? roundMoney(installmentCash.downPayments)
    : 0;
  const duesCollected = installmentCash
    ? roundMoney(installmentCash.collections)
    : 0;
  const drawerTotal = roundMoney(
    fullPayments + installmentSales + duesCollected
  );
  const drawerMethods = combinePaymentMix([
    salesMix,
    installmentCash?.methods ?? [],
  ]);
  const drawerBreakdown = installmentCash
    ? [
        { key: "full", label: "Full payments", amount: fullPayments },
        { key: "down", label: "Installment sales", amount: installmentSales },
        { key: "dues", label: "Dues collected", amount: duesCollected },
      ]
    : [{ key: "full", label: "Full payments", amount: fullPayments }];

  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4",
        hasNet
          ? "md:grid-rows-3 [grid-template-areas:'rev_orders'_'aov_profit'_'exp_net'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'aov_profit_drawer_drawer'_'exp_net_drawer_drawer']"
          : hasProfit
            ? "md:grid-rows-2 [grid-template-areas:'rev_orders'_'aov_profit'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'aov_profit_drawer_drawer']"
            : "md:grid-rows-2 [grid-template-areas:'rev_orders'_'aov_aov'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'aov_aov_drawer_drawer']"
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
        className="[grid-area:drawer]"
        title="Cash in drawer today"
        total={drawerTotal}
        breakdown={drawerBreakdown}
        slices={mixSlices(drawerMethods)}
        emptyLabel="No collections today"
      />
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
      {todayExpenses ? (
        <StatCard
          className="h-full [grid-area:exp]"
          title="Today's expenses"
          value={todayExpenses.total}
          change={todayExpenses.change}
          isCurrency
          icon={<Banknote className={iconSm} aria-hidden />}
          iconClassName="bg-amber-500/15 text-amber-700 dark:text-amber-400 dark:bg-amber-500/25"
        />
      ) : null}
      {todayNet ? (
        <StatCard
          className="h-full [grid-area:net]"
          title="Today's net profit"
          value={todayNet.total}
          change={todayNet.change}
          isCurrency
          icon={<CircleDollarSign className={iconSm} aria-hidden />}
          iconClassName="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 dark:bg-emerald-500/25"
        />
      ) : null}
    </div>
  );
}
