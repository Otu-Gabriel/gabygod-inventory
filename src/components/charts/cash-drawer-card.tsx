"use client";

import { MixDonutCard } from "@/components/charts/mix-donut-card";
import type { PaymentMixRow } from "@/lib/payment-mix";
import { roundMoney } from "@/lib/utils";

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

export function CashDrawerCard({
  className,
  title = "Cash in drawer",
  fullPayments,
  installmentSales = 0,
  duesCollected = 0,
  methods,
  showInstallmentSources = false,
  emptyLabel = "No collections in this period",
  compact = false,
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
}) {
  const full = roundMoney(fullPayments);
  const down = showInstallmentSources ? roundMoney(installmentSales) : 0;
  const dues = showInstallmentSources ? roundMoney(duesCollected) : 0;
  const total = roundMoney(full + down + dues);

  return (
    <MixDonutCard
      className={className}
      title={title}
      total={total}
      compact={compact}
      breakdown={
        showInstallmentSources
          ? [
              { key: "full", label: "Full payments", amount: full },
              { key: "down", label: "Installment sales", amount: down },
              { key: "dues", label: "Dues collected", amount: dues },
            ]
          : [{ key: "full", label: "Full payments", amount: full }]
      }
      slices={methods.map((row, index) => ({
        key: row.method,
        label: row.label,
        amount: row.amount,
        color: methodColor(row.method, index),
      }))}
      emptyLabel={emptyLabel}
    />
  );
}
