"use client";

import {
  MixDonutCard,
  MixDonutPieBlock,
  mixDonutMinHeightDualClass,
} from "@/components/charts/mix-donut-card";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import {
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardTitleClass,
  dashboardKpiSubtextClass,
  dashboardKpiValueClass,
} from "@/lib/dashboard-card";
import { buildMethodLeftovers, type PaymentMixRow } from "@/lib/payment-mix";
import { cn, roundMoney } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";

const METHOD_COLORS: Record<string, string> = {
  cash: "hsl(142, 65%, 42%)",
  mobile_money: "hsl(38, 92%, 50%)",
  bank_transfer: "hsl(199, 55%, 38%)",
  card: "hsl(25, 95%, 53%)",
  other: "hsl(220, 10%, 55%)",
  unspecified: "hsl(220, 10%, 55%)",
};

const FALLBACK_COLORS = [
  "hsl(38, 92%, 50%)",
  "hsl(211, 90%, 48%)",
  "hsl(25, 95%, 53%)",
  "hsl(142, 65%, 42%)",
  "hsl(220, 10%, 55%)",
];

const SPENT_COLOR = "hsl(0, 72%, 52%)";

function methodColor(method: string, index: number) {
  return (
    METHOD_COLORS[method] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]
  );
}

export function CashDrawerCard({
  className,
  title = "Cash received",
  fullPayments,
  installmentSales = 0,
  duesCollected = 0,
  methods,
  showInstallmentSources = false,
  emptyLabel = "No collections in this period",
  compact = false,
  expenseMix,
}: {
  className?: string;
  title?: string;
  fullPayments: number;
  installmentSales?: number;
  duesCollected?: number;
  methods: PaymentMixRow[];
  showInstallmentSources?: boolean;
  emptyLabel?: string;
  compact?: boolean;
  expenseMix?: PaymentMixRow[] | null;
}) {
  const formatCurrency = useCurrency();
  const full = roundMoney(fullPayments);
  const down = showInstallmentSources ? roundMoney(installmentSales) : 0;
  const dues = showInstallmentSources ? roundMoney(duesCollected) : 0;
  const total = roundMoney(full + down + dues);
  const collectedSlices = methods.map((row, index) => ({
    key: row.method,
    label: row.label,
    amount: row.amount,
    color: methodColor(row.method, index),
  }));
  const breakdown = showInstallmentSources
    ? [
        { key: "full", label: "Full payments", amount: full },
        { key: "down", label: "Installment sales", amount: down },
        { key: "dues", label: "Dues collected", amount: dues },
      ]
    : [{ key: "full", label: "Full payments", amount: full }];

  if (expenseMix == null) {
    return (
      <MixDonutCard
        className={className}
        title={title}
        total={total}
        compact={compact}
        breakdown={breakdown}
        slices={collectedSlices}
        emptyLabel={emptyLabel}
      />
    );
  }

  const leftovers = buildMethodLeftovers(methods, expenseMix);
  const spentTotal = roundMoney(
    leftovers.reduce((sum, row) => sum + row.expenses, 0),
  );
  const leftoverTotal = roundMoney(
    leftovers.reduce((sum, row) => sum + row.left, 0),
  );
  const leftoverSlices = [
    ...leftovers
      .filter((row) => row.left > 0)
      .map((row, index) => ({
        key: row.method,
        label: row.label,
        amount: row.left,
        color: methodColor(row.method, index),
      })),
    ...(spentTotal > 0
      ? [
          {
            key: "spent",
            label: "Spent",
            amount: spentTotal,
            color: SPENT_COLOR,
          },
        ]
      : []),
  ];

  return (
    <Card
      className={cn(
        dashboardKpiCardClass,
        mixDonutMinHeightDualClass,
        "h-full justify-between overflow-visible",
        className,
      )}
    >
      <div className="rounded-t-lg border-b border-border bg-muted/70 px-2.5 py-2 dark:bg-secondary">
        <CardTitle
          className={cn(dashboardKpiCardTitleClass, "min-w-0 text-foreground")}
        >
          {title}
        </CardTitle>
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {breakdown.map((row) => (
            <li
              key={row.key}
              className="min-w-0 rounded-md bg-background/80 px-1.5 py-0.5 text-[0.6rem] leading-tight ring-1 ring-border sm:text-[0.65rem]"
            >
              <span className="text-muted-foreground">{row.label}</span>{" "}
              <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatCurrency(row.amount)}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <CardContent
        className={cn(
          dashboardKpiCardContentClass,
          "flex min-h-0 flex-1 flex-col px-2.5 pb-2 pt-1.5",
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 items-stretch gap-2">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="w-fit max-w-full rounded-md bg-emerald-500/10 px-1.5 py-0.5 ring-1 ring-inset ring-emerald-500/15 dark:bg-emerald-500/10">
              <p
                className={cn(dashboardKpiSubtextClass, "mt-0 text-muted-foreground")}
              >
                Received
              </p>
              <div
                className={cn(
                  dashboardKpiValueClass,
                  "text-emerald-600 dark:text-emerald-400",
                )}
              >
                {formatCurrency(total)}
              </div>
              <p
                className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}
              >
                Before expenses
              </p>
            </div>
            <MixDonutPieBlock
              slices={collectedSlices}
              emptyLabel={emptyLabel}
              format={formatCurrency}
              size="dual"
            />
          </div>
          <div
            className="my-auto h-[4.25rem] w-px shrink-0 bg-border/70 sm:h-[5.25rem]"
            aria-hidden
          />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col items-end text-right">
            <div
              className={cn(
                "w-fit max-w-full rounded-md px-1.5 py-0.5 ring-1 ring-inset",
                leftoverTotal < 0
                  ? "bg-rose-500/10 ring-rose-500/15 dark:bg-rose-500/10"
                  : "bg-primary/15 ring-primary/20 dark:bg-primary/25",
              )}
            >
              <p
                className={cn(dashboardKpiSubtextClass, "mt-0 text-muted-foreground")}
              >
                Left after expenses
              </p>
              <div
                className={cn(
                  dashboardKpiValueClass,
                  leftoverTotal < 0
                    ? "text-red-500 dark:text-red-400"
                    : "text-primary",
                )}
              >
                {formatCurrency(leftoverTotal)}
              </div>
              <p className={cn(dashboardKpiSubtextClass, "text-muted-foreground")}>
                Spent{" "}
                <span className="font-semibold tabular-nums text-rose-500 dark:text-rose-400">
                  {formatCurrency(spentTotal)}
                </span>
              </p>
            </div>
            <MixDonutPieBlock
              slices={leftoverSlices}
              emptyLabel={emptyLabel}
              format={formatCurrency}
              size="dual"
              pieSide="start"
              tooltipPreferLeft
              align="end"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
