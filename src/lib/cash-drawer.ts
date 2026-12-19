import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import {
  buildMethodLeftovers,
  combinePaymentMix,
  type MethodLeftoverRow,
  type PaymentMixRow,
} from "@/lib/payment-mix";
import { roundMoney } from "@/lib/utils";
import { getInstallmentCashReceived } from "@/lib/installment-collections";
import { getFullPaymentMix } from "@/lib/report-live-queries";
import { getPeriodExpenseMix } from "@/lib/expenses";
import type { ReportDateRange } from "@/lib/report-snapshot";

export type DrawerCashSummary = {
  fullPayments: number;
  installmentSales: number;
  duesCollected: number;
  methods: PaymentMixRow[];
  includeInstallments: boolean;
  expenseMix?: PaymentMixRow[];
  leftovers?: MethodLeftoverRow[];
};

function withLabels(
  rows: Array<{ method: string; amount: number }>
): PaymentMixRow[] {
  return rows.map((row) => ({
    method: row.method,
    label: formatPaymentMethodLabel(row.method),
    amount: row.amount,
  }));
}

export async function getDrawerCashSummary(
  organizationId: string,
  range: ReportDateRange,
  includeInstallments: boolean,
  includeExpenseLeftover = false,
  branchId?: string | null
): Promise<DrawerCashSummary> {
  const [fullRows, installmentCash, expenseMix] = await Promise.all([
    getFullPaymentMix(organizationId, range, branchId),
    includeInstallments
      ? getInstallmentCashReceived(
          organizationId,
          range.start,
          range.end,
          branchId
        )
      : Promise.resolve(null),
    includeExpenseLeftover
      ? getPeriodExpenseMix(organizationId, range, branchId)
      : Promise.resolve(undefined),
  ]);

  const fullMethods = withLabels(fullRows);
  const fullPayments = roundMoney(
    fullMethods.reduce((sum, row) => sum + row.amount, 0)
  );

  const methods = installmentCash
    ? combinePaymentMix([fullMethods, installmentCash.methods])
    : fullMethods;

  const leftovers =
    expenseMix != null ? buildMethodLeftovers(methods, expenseMix) : undefined;

  return {
    fullPayments,
    installmentSales: installmentCash?.downPayments ?? 0,
    duesCollected: installmentCash?.collections ?? 0,
    methods,
    includeInstallments: Boolean(installmentCash),
    ...(expenseMix != null ? { expenseMix, leftovers } : {}),
  };
}
