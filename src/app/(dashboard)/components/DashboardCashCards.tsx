"use client";

import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrency } from "@/hooks/useCurrency";
import { Banknote, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
  dashboardKpiCardTitleClass,
  dashboardKpiIconClass,
  dashboardKpiSubtextClass,
  dashboardKpiValueClass,
} from "@/lib/dashboard-card";

export type DashboardPaymentMixRow = {
  method: string;
  label: string;
  amount: number;
};

interface DashboardCashCardsProps {
  salesMix: DashboardPaymentMixRow[];
  installmentCash?: {
    total: number;
    downPayments: number;
    collections: number;
    methods: DashboardPaymentMixRow[];
  } | null;
}

function iconTile(icon: ReactNode, className: string) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md",
        dashboardKpiIconClass,
        className
      )}
    >
      {icon}
    </div>
  );
}

function MethodList({
  methods,
  emptyLabel,
  formatCurrency,
}: {
  methods: DashboardPaymentMixRow[];
  emptyLabel: string;
  formatCurrency: (value: number) => string;
}) {
  if (methods.length === 0) {
    return (
      <p className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}>
        {emptyLabel}
      </p>
    );
  }

  return (
    <ul className="space-y-1">
      {methods.map((method) => (
        <li
          key={method.method}
          className="flex items-baseline justify-between gap-2 text-[0.65rem] sm:text-xs"
        >
          <span className="truncate text-muted-foreground">{method.label}</span>
          <span className="shrink-0 font-semibold tabular-nums">
            {formatCurrency(method.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function DashboardCashCards({
  salesMix,
  installmentCash,
}: DashboardCashCardsProps) {
  const formatCurrency = useCurrency();
  const salesTotal = salesMix.reduce((sum, row) => sum + row.amount, 0);

  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3",
        !installmentCash && "sm:grid-cols-1 lg:max-w-md"
      )}
    >
      <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
        <CardHeader className={dashboardKpiCardHeaderClass}>
          <CardTitle
            className={cn(
              dashboardKpiCardTitleClass,
              "min-w-0 flex-1 line-clamp-2 leading-tight"
            )}
          >
            Today&apos;s sales by method
          </CardTitle>
          {iconTile(
            <Wallet className="h-3 w-3" aria-hidden />,
            "bg-violet-500/15 text-violet-600 dark:bg-violet-500/25 dark:text-violet-300"
          )}
        </CardHeader>
        <CardContent className={dashboardKpiCardContentClass}>
          <div className={dashboardKpiValueClass}>
            {formatCurrency(salesTotal)}
          </div>
          <p className={cn(dashboardKpiSubtextClass, "mb-1.5 text-muted-foreground")}>
            Cash taken on today&apos;s sales
          </p>
          <MethodList
            methods={salesMix}
            emptyLabel="No sales payments today"
            formatCurrency={formatCurrency}
          />
        </CardContent>
      </Card>

      {installmentCash ? (
        <Card className={cn(dashboardKpiCardClass, "min-w-0")}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle
              className={cn(
                dashboardKpiCardTitleClass,
                "min-w-0 flex-1 line-clamp-2 leading-tight"
              )}
            >
              Installment received today
            </CardTitle>
            {iconTile(
              <Banknote className="h-3 w-3" aria-hidden />,
              "bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-200"
            )}
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>
              {formatCurrency(installmentCash.total)}
            </div>
            <p className={cn(dashboardKpiSubtextClass, "mb-1.5 text-muted-foreground")}>
              Down {formatCurrency(installmentCash.downPayments)} · Later{" "}
              {formatCurrency(installmentCash.collections)}
            </p>
            <MethodList
              methods={installmentCash.methods}
              emptyLabel="No installment cash today"
              formatCurrency={formatCurrency}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
