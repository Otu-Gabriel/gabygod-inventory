import { roundMoney } from "@/lib/utils";

export function roundPaymentMix(
  rows: Array<{ method: string; amount: number }>
) {
  return rows
    .map((row) => ({
      method: row.method,
      amount: roundMoney(Number(row.amount)),
    }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

export type PaymentMixRow = {
  method: string;
  label: string;
  amount: number;
};

export function combinePaymentMix(groups: PaymentMixRow[][]): PaymentMixRow[] {
  const combined = new Map<string, PaymentMixRow>();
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
