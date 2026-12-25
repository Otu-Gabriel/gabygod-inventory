import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/utils";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import { withDbRetry } from "@/lib/db-retry";
import type { PaymentMixRow } from "@/lib/payment-mix";

export interface ExpenseDateRange {
  start?: Date;
  end?: Date;
}

export const EXPENSE_CATEGORIES = [
  { value: "rent", label: "Rent" },
  { value: "utilities", label: "Utilities" },
  { value: "salaries", label: "Salaries" },
  { value: "transport", label: "Transport" },
  { value: "supplies", label: "Supplies" },
  { value: "other", label: "Other" },
] as const;

export type ExpenseCategoryValue = (typeof EXPENSE_CATEGORIES)[number]["value"];

const CATEGORY_VALUES = new Set<string>(
  EXPENSE_CATEGORIES.map((item) => item.value)
);

export const MAX_EXPENSE_NOTES_LENGTH = 500;
export const MAX_EXPENSE_CATEGORY_LENGTH = 80;

export function isPresetExpenseCategory(value: string): boolean {
  return CATEGORY_VALUES.has(value);
}

export function formatExpenseCategoryLabel(category: string): string {
  const match = EXPENSE_CATEGORIES.find((item) => item.value === category);
  if (match) return match.label;
  if (!category) return "Other";
  return category.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function parseExpenseDateInput(value: string): Date | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [year, month, day] = trimmed.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function expenseDateToInputValue(date: Date | string): string {
  const dateObj = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dateObj.getTime())) return "";
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function normalizeExpenseCategory(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const category = raw.trim().replace(/\s+/g, " ");
  if (!category) return null;
  if (category.length > MAX_EXPENSE_CATEGORY_LENGTH) return null;
  return category;
}

export function parseExpenseAmount(raw: unknown): number | null {
  const amount =
    typeof raw === "number"
      ? raw
      : typeof raw === "string"
        ? Number.parseFloat(raw)
        : NaN;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return roundMoney(amount);
}

export function parseExpenseNotes(raw: unknown): string | null | undefined {
  if (raw == null) return null;
  if (typeof raw !== "string") return undefined;
  const notes = raw.trim();
  if (notes.length > MAX_EXPENSE_NOTES_LENGTH) return undefined;
  return notes || null;
}

export function expenseDateWhere(
  organizationId: string,
  range: ExpenseDateRange,
  branchId?: string | null
): Prisma.ExpenseWhereInput {
  const branchPart = branchId ? { branchId } : {};
  if (!range.start && !range.end) {
    return { organizationId, ...branchPart };
  }
  return {
    organizationId,
    ...branchPart,
    date: {
      ...(range.start ? { gte: range.start } : {}),
      ...(range.end ? { lte: range.end } : {}),
    },
  };
}

export async function getPeriodExpenseTotal(
  organizationId: string,
  range: ExpenseDateRange,
  branchId?: string | null
): Promise<number> {
  const agg = await withDbRetry(() =>
    prisma.expense.aggregate({
      where: expenseDateWhere(organizationId, range, branchId),
      _sum: { amount: true },
    })
  );
  return roundMoney(agg._sum.amount ?? 0);
}

export async function getPeriodExpenseMix(
  organizationId: string,
  range: ExpenseDateRange,
  branchId?: string | null
): Promise<PaymentMixRow[]> {
  const grouped = await withDbRetry(() =>
    prisma.expense.groupBy({
      by: ["paymentMethod"],
      where: expenseDateWhere(organizationId, range, branchId),
      _sum: { amount: true },
    })
  );

  return grouped
    .map((row) => {
      const method = row.paymentMethod?.trim() || "unspecified";
      return {
        method,
        label: formatPaymentMethodLabel(method),
        amount: roundMoney(row._sum.amount ?? 0),
      };
    })
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

export async function getMonthlyExpenseTotals(
  organizationId: string,
  range: ExpenseDateRange,
  branchId?: string | null
): Promise<Array<{ month: string; expenses: number }>> {
  const parts: Prisma.Sql[] = [
    Prisma.sql`e."organizationId" = ${organizationId}`,
  ];
  if (branchId) {
    parts.push(Prisma.sql`e."branchId" = ${branchId}`);
  }
  if (range.start) {
    parts.push(Prisma.sql`e."date" >= CAST(${range.start.toISOString()} AS timestamp)`);
  }
  if (range.end) {
    parts.push(Prisma.sql`e."date" <= CAST(${range.end.toISOString()} AS timestamp)`);
  }
  const whereSql = Prisma.join(parts, " AND ");

  const rows = await prisma.$queryRaw<
    Array<{ month: string; expenses: number }>
  >`
    SELECT to_char(e."date", 'YYYY-MM') AS month,
           COALESCE(SUM(e.amount), 0)::float AS expenses
    FROM "Expense" e
    WHERE ${whereSql}
    GROUP BY to_char(e."date", 'YYYY-MM')
    ORDER BY month ASC
  `;

  return rows.map((row) => ({
    month: row.month,
    expenses: roundMoney(Number(row.expenses)),
  }));
}

export function withOperatingExpenseMetrics<
  T extends { totalRevenue: number; grossProfit: number | null },
>(
  summary: T,
  totalExpenses: number
): T & {
  totalExpenses: number;
  netProfit: number | null;
  netMargin: number | null;
} {
  const expenses = roundMoney(totalExpenses);
  const netProfit =
    summary.grossProfit != null
      ? roundMoney(summary.grossProfit - expenses)
      : null;
  const netMargin =
    netProfit != null
      ? summary.totalRevenue > 0
        ? Math.round((netProfit / summary.totalRevenue) * 10000) / 100
        : 0
      : null;

  return {
    ...summary,
    totalExpenses: expenses,
    netProfit,
    netMargin,
  };
}

