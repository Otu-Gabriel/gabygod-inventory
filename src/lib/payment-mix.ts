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

export type MethodLeftoverRow = {
  method: string;
  label: string;
  collected: number;
  expenses: number;
  left: number;
};

/** Collected in a method minus expenses paid with that method. */
export function buildMethodLeftovers(
  collected: PaymentMixRow[],
  expenses: PaymentMixRow[]
): MethodLeftoverRow[] {
  const map = new Map<string, MethodLeftoverRow>();
  for (const row of collected) {
    const amount = roundMoney(row.amount);
    map.set(row.method, {
      method: row.method,
      label: row.label,
      collected: amount,
      expenses: 0,
      left: amount,
    });
  }
  for (const row of expenses) {
    const spend = roundMoney(row.amount);
    const current = map.get(row.method);
    if (current) {
      current.expenses = roundMoney(current.expenses + spend);
      current.left = roundMoney(current.collected - current.expenses);
    } else {
      map.set(row.method, {
        method: row.method,
        label: row.label,
        collected: 0,
        expenses: spend,
        left: roundMoney(-spend),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (b.collected !== a.collected) return b.collected - a.collected;
    return b.expenses - a.expenses;
  });
}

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
