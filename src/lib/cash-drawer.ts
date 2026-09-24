import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import { combinePaymentMix, type PaymentMixRow } from "@/lib/payment-mix";
import { roundMoney } from "@/lib/utils";
import { getInstallmentCashReceived } from "@/lib/installment-collections";
import { getFullPaymentMix } from "@/lib/report-live-queries";
import type { ReportDateRange } from "@/lib/report-snapshot";

export type DrawerCashSummary = {
  fullPayments: number;
  installmentSales: number;
  duesCollected: number;
  methods: PaymentMixRow[];
  includeInstallments: boolean;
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
  includeInstallments: boolean
): Promise<DrawerCashSummary> {
  const [fullRows, installmentCash] = await Promise.all([
    getFullPaymentMix(organizationId, range),
    includeInstallments
      ? getInstallmentCashReceived(organizationId, range.start, range.end)
      : Promise.resolve(null),
  ]);

  const fullMethods = withLabels(fullRows);
  const fullPayments = roundMoney(
    fullMethods.reduce((sum, row) => sum + row.amount, 0)
  );

  if (!installmentCash) {
    return {
      fullPayments,
      installmentSales: 0,
      duesCollected: 0,
      methods: fullMethods,
      includeInstallments: false,
    };
  }

  return {
    fullPayments,
    installmentSales: installmentCash.downPayments,
    duesCollected: installmentCash.collections,
    methods: combinePaymentMix([fullMethods, installmentCash.methods]),
    includeInstallments: true,
  };
}
