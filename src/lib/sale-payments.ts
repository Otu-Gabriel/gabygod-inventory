import { roundMoney } from "@/lib/utils";

export const SALE_PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "mobile_money", label: "Mobile Money" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
] as const;

export type SalePaymentMethodValue =
  (typeof SALE_PAYMENT_METHODS)[number]["value"];

export type SalePaymentDraft = {
  key: string;
  method: string;
  amount: number;
};

export type SalePaymentRecord = {
  method: string;
  amount: number;
};

const METHOD_VALUES: Set<string> = new Set(
  SALE_PAYMENT_METHODS.map((method) => method.value)
);

export function isSalePaymentMethod(value: string): boolean {
  return METHOD_VALUES.has(value);
}

export function formatPaymentMethodLabel(method: string): string {
  const match = SALE_PAYMENT_METHODS.find((item) => item.value === method);
  if (match) return match.label;
  if (method === "split") return "Multiple methods";
  if (method === "unspecified") return "Unspecified";
  if (!method) return "";
  return method.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

export function createSalePaymentDraft(
  method = "cash",
  amount = 0
): SalePaymentDraft {
  return {
    key: `pay-${Math.random().toString(36).slice(2, 10)}`,
    method,
    amount,
  };
}

export function syncSalePaymentAmounts(
  amountDue: number,
  payments: SalePaymentDraft[],
  manualIndex: number
): SalePaymentDraft[] {
  const due = roundMoney(Math.max(0, amountDue));
  if (payments.length === 0) {
    return [createSalePaymentDraft("cash", due)];
  }
  if (payments.length === 1) {
    return [{ ...payments[0], amount: due }];
  }

  const clampedManual = Math.min(
    Math.max(0, manualIndex),
    payments.length - 1
  );
  const autoIndex =
    payments.length === 2
      ? clampedManual === 0
        ? 1
        : 0
      : clampedManual === payments.length - 1
        ? payments.length - 2
        : payments.length - 1;

  let typedSum = 0;
  for (let i = 0; i < payments.length; i += 1) {
    if (i === autoIndex) continue;
    typedSum += Math.max(0, Number(payments[i].amount) || 0);
  }
  const remainder = roundMoney(due - typedSum);

  return payments.map((payment, index) => ({
    ...payment,
    amount:
      index === autoIndex
        ? Math.max(0, remainder)
        : roundMoney(Math.max(0, Number(payment.amount) || 0)),
  }));
}

export function salePaymentsTotal(payments: { amount: number }[]): number {
  return roundMoney(
    payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0)
  );
}

export function salePaymentsMatchDue(
  payments: { amount: number }[],
  amountDue: number
): boolean {
  return Math.abs(salePaymentsTotal(payments) - roundMoney(amountDue)) < 0.015;
}

export function nextUnusedPaymentMethod(
  payments: { method: string }[]
): string {
  const used = new Set(payments.map((payment) => payment.method));
  return (
    SALE_PAYMENT_METHODS.find((method) => !used.has(method.value))?.value ||
    "other"
  );
}

export function salePaymentsForSave(
  payments: SalePaymentDraft[]
): SalePaymentRecord[] {
  return payments
    .filter((payment) => payment.amount > 0)
    .map((payment) => ({
      method: payment.method,
      amount: roundMoney(payment.amount),
    }));
}

export function summarizeSalePaymentMethod(
  payments: SalePaymentRecord[]
): string {
  const used = payments.filter((payment) => payment.amount > 0);
  if (used.length === 0) return "cash";
  if (used.length === 1) return used[0].method;
  return "split";
}

export function getVisibleSalePayments(sale: {
  totalAmount?: number;
  paymentMethod?: string | null;
  payments?: SalePaymentRecord[] | null;
}): SalePaymentRecord[] {
  const stored = (sale.payments ?? []).filter(
    (payment) =>
      payment.amount > 0 &&
      payment.method &&
      payment.method !== "split"
  );
  if (stored.length > 0) return stored;

  const fallback = sale.paymentMethod;
  if (fallback && fallback !== "split") {
    return [
      {
        method: fallback,
        amount: Number(sale.totalAmount) || 0,
      },
    ];
  }
  return [];
}

export function parseSalePaymentsInput(
  input: unknown
): SalePaymentRecord[] | null {
  if (!Array.isArray(input) || input.length === 0) return null;

  const parsed: SalePaymentRecord[] = [];
  for (const row of input) {
    if (!row || typeof row !== "object") continue;
    const method = String(
      (row as { method?: unknown }).method || ""
    ).trim();
    const amount = Number((row as { amount?: unknown }).amount);
    if (!isSalePaymentMethod(method) || !Number.isFinite(amount) || amount < 0) {
      return null;
    }
    if (amount === 0) continue;
    parsed.push({ method, amount: roundMoney(amount) });
  }
  return parsed;
}
