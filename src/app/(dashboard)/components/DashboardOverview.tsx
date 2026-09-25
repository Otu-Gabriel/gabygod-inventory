"use client";

import {
  BadgePercent,
  Banknote,
  CircleDollarSign,
  DollarSign,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { CashDrawerCard } from "@/components/charts/cash-drawer-card";
import { cn, roundMoney } from "@/lib/utils";
import { StatCard } from "./StatsCards";
import { combinePaymentMix, type PaymentMixRow } from "@/lib/payment-mix";

export type DashboardPaymentMixRow = PaymentMixRow;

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
  expenseMix?: PaymentMixRow[] | null;
}

const iconSm = "h-3 w-3";

export function DashboardOverview({
  stats,
  adminProfit,
  todayExpenses,
  todayNet,
  salesMix,
  installmentCash,
  expenseMix,
}: DashboardOverviewProps) {
  const hasProfit = Boolean(adminProfit);
  const hasNet = Boolean(todayNet && todayExpenses);
  const fullPayments = roundMoney(
    salesMix.reduce((sum, row) => sum + row.amount, 0),
  );
  const installmentSales = installmentCash
    ? roundMoney(installmentCash.downPayments)
    : 0;
  const duesCollected = installmentCash
    ? roundMoney(installmentCash.collections)
    : 0;
  const drawerMethods = combinePaymentMix([
    salesMix,
    installmentCash?.methods ?? [],
  ]);

  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4",
        hasNet
          ? "md:grid-rows-3 [grid-template-areas:'rev_orders'_'aov_profit'_'exp_net'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'aov_profit_drawer_drawer'_'exp_net_drawer_drawer']"
          : hasProfit
            ? "md:grid-rows-2 [grid-template-areas:'rev_orders'_'aov_profit'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'aov_profit_drawer_drawer']"
            : "md:grid-rows-2 [grid-template-areas:'rev_orders'_'aov_aov'_'drawer_drawer'] md:[grid-template-areas:'rev_orders_drawer_drawer'_'aov_aov_drawer_drawer']",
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
      <CashDrawerCard
        className="[grid-area:drawer]"
        title="Cash received today"
        fullPayments={fullPayments}
        installmentSales={installmentSales}
        duesCollected={duesCollected}
        methods={drawerMethods}
        showInstallmentSources={Boolean(installmentCash)}
        expenseMix={expenseMix}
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
