"use client";

import {
  BadgePercent,
  DollarSign,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrency } from "@/hooks/useCurrency";
import { cn } from "@/lib/utils";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
  dashboardKpiCardTitleClass,
  dashboardKpiSubtextClass,
  dashboardKpiValueClass,
} from "@/lib/dashboard-card";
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

function MixDonutCard({
  title,
  total,
  subtitle,
  methods,
  emptyLabel,
  className,
}: {
  title: string;
  total: number;
  subtitle: string;
  methods: DashboardPaymentMixRow[];
  emptyLabel: string;
  className?: string;
}) {
  const formatCurrency = useCurrency();
  const chartData = methods.filter((row) => row.amount > 0);
  const sum = chartData.reduce((acc, row) => acc + row.amount, 0);
  const hasSlices = chartData.length > 0 && sum > 0;

  return (
    <Card
      className={cn(
        dashboardKpiCardClass,
        "h-full min-h-[13rem] justify-between overflow-hidden",
        className
      )}
    >
      <CardHeader className={dashboardKpiCardHeaderClass}>
        <CardTitle
          className={cn(
            dashboardKpiCardTitleClass,
            "min-w-0 flex-1 line-clamp-2 leading-tight"
          )}
        >
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent
        className={cn(
          dashboardKpiCardContentClass,
          "flex min-h-0 flex-1 flex-col gap-1"
        )}
      >
        <div className={cn(dashboardKpiValueClass, "text-base sm:text-lg")}>
          {formatCurrency(total)}
        </div>
        <p className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}>
          {subtitle}
        </p>
        <div className="mt-auto flex min-h-0 flex-1 items-center gap-3 pt-2">
          {hasSlices ? (
            <ul className="min-w-0 flex-1 space-y-1.5">
              {chartData.map((row, index) => {
                const pct = Math.round((row.amount / sum) * 100);
                return (
                  <li key={row.method} className="flex items-start gap-1.5">
                    <span
                      className="mt-0.5 h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: methodColor(row.method, index) }}
                    />
                    <div className="min-w-0 leading-tight">
                      <div className="text-[0.65rem] font-semibold tabular-nums text-foreground">
                        {pct}% {row.label}
                      </div>
                      <div className="truncate text-[0.6rem] text-muted-foreground">
                        {formatCurrency(row.amount)}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p
              className={cn(
                dashboardKpiSubtextClass,
                "min-w-0 flex-1 text-muted-foreground"
              )}
            >
              {emptyLabel}
            </p>
          )}
          <div className="relative h-[7.5rem] w-[7.5rem] shrink-0 sm:h-[8.25rem] sm:w-[8.25rem]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    hasSlices
                      ? chartData
                      : [{ method: "empty", label: emptyLabel, amount: 1 }]
                  }
                  dataKey="amount"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="58%"
                  outerRadius="92%"
                  paddingAngle={hasSlices ? 3 : 0}
                  stroke="hsl(var(--card))"
                  strokeWidth={3}
                  startAngle={90}
                  endAngle={-270}
                >
                  {(hasSlices
                    ? chartData
                    : [{ method: "empty", label: emptyLabel, amount: 1 }]
                  ).map((row, index) => (
                    <Cell
                      key={row.method}
                      fill={
                        hasSlices
                          ? methodColor(row.method, index)
                          : "hsl(var(--muted))"
                      }
                    />
                  ))}
                </Pie>
                {hasSlices ? (
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      formatCurrency(value),
                      name,
                    ]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                      color: "hsl(var(--popover-foreground))",
                      fontSize: "0.7rem",
                    }}
                  />
                ) : null}
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </CardContent>
    </Card>
  );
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
        methods={salesMix}
        emptyLabel="No full-payment collections today"
      />
      {installmentCash ? (
        <MixDonutCard
          className="[grid-area:inst]"
          title="Installment received today"
          total={installmentCash.total}
          subtitle={`Down ${formatCurrency(installmentCash.downPayments)} · Later ${formatCurrency(installmentCash.collections)}`}
          methods={installmentCash.methods}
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
