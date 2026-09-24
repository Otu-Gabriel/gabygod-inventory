import type { InventorySnapshotSummary } from "@/lib/inventory-snapshot";
import type {
  FinancialSnapshotSummary,
  SalesSnapshotSummary,
} from "@/lib/report-snapshot";

export interface CombinedSnapshotCompareSide {
  id: string;
  name: string;
  capturedAt: string;
  periodLabel: string | null;
  includeCost: boolean;
  inventorySummary: InventorySnapshotSummary;
  salesSummary: SalesSnapshotSummary;
  financialSummary: FinancialSnapshotSummary;
}

export interface CombinedMetricDelta {
  section: "sales" | "financial" | "inventory";
  key: string;
  label: string;
  from: number | null;
  to: number | null;
  delta: number | null;
  isCurrency?: boolean;
  isPercent?: boolean;
}

export interface CombinedSnapshotComparison {
  from: {
    id: string;
    name: string;
    capturedAt: string;
    periodLabel: string | null;
  };
  to: {
    id: string;
    name: string;
    capturedAt: string;
    periodLabel: string | null;
  };
  sections: Array<{
    title: string;
    deltas: CombinedMetricDelta[];
  }>;
}

function metricDelta(
  section: CombinedMetricDelta["section"],
  key: string,
  label: string,
  from: number | null | undefined,
  to: number | null | undefined,
  options?: { isCurrency?: boolean; isPercent?: boolean }
): CombinedMetricDelta {
  const fromValue = from ?? null;
  const toValue = to ?? null;
  const delta =
    fromValue != null && toValue != null ? toValue - fromValue : null;

  return {
    section,
    key,
    label,
    from: fromValue,
    to: toValue,
    delta,
    isCurrency: options?.isCurrency,
    isPercent: options?.isPercent,
  };
}

export function compareCombinedSnapshots(
  from: CombinedSnapshotCompareSide,
  to: CombinedSnapshotCompareSide
): CombinedSnapshotComparison {
  const salesDeltas: CombinedMetricDelta[] = [
    metricDelta(
      "sales",
      "totalRevenue",
      "Total Revenue",
      from.salesSummary.totalRevenue,
      to.salesSummary.totalRevenue,
      { isCurrency: true }
    ),
    metricDelta(
      "sales",
      "totalOrders",
      "Total Orders",
      from.salesSummary.totalOrders,
      to.salesSummary.totalOrders
    ),
    metricDelta(
      "sales",
      "averageOrderValue",
      "Average Order Value",
      from.salesSummary.averageOrderValue,
      to.salesSummary.averageOrderValue,
      { isCurrency: true }
    ),
    metricDelta(
      "sales",
      "fullPaymentRevenue",
      "Full Payment Revenue",
      from.salesSummary.fullPaymentRevenue,
      to.salesSummary.fullPaymentRevenue,
      { isCurrency: true }
    ),
    metricDelta(
      "sales",
      "installmentRevenue",
      "Installment Revenue",
      from.salesSummary.installmentRevenue,
      to.salesSummary.installmentRevenue,
      { isCurrency: true }
    ),
    metricDelta(
      "sales",
      "installmentCollected",
      "Installment Collected",
      from.salesSummary.installmentCollected,
      to.salesSummary.installmentCollected,
      { isCurrency: true }
    ),
  ];

  const fromInstallmentAmount =
    from.financialSummary.installmentStats?.totalInstallmentAmount ?? 0;
  const toInstallmentAmount =
    to.financialSummary.installmentStats?.totalInstallmentAmount ?? 0;
  const fromSalesRevenue =
    from.financialSummary.fullPaymentRevenue ??
    from.financialSummary.totalRevenue - fromInstallmentAmount;
  const toSalesRevenue =
    to.financialSummary.fullPaymentRevenue ??
    to.financialSummary.totalRevenue - toInstallmentAmount;

  const financialDeltas: CombinedMetricDelta[] = [
    metricDelta(
      "financial",
      "totalRevenue",
      "Total Revenue",
      from.financialSummary.totalRevenue,
      to.financialSummary.totalRevenue,
      { isCurrency: true }
    ),
    metricDelta(
      "financial",
      "fullPaymentRevenue",
      "Sales Revenue",
      fromSalesRevenue,
      toSalesRevenue,
      { isCurrency: true }
    ),
    metricDelta(
      "financial",
      "installmentContractValue",
      "Total Installment",
      from.financialSummary.installmentStats?.totalInstallmentAmount,
      to.financialSummary.installmentStats?.totalInstallmentAmount,
      { isCurrency: true }
    ),
  ];

  if (from.includeCost && to.includeCost) {
    financialDeltas.push(
      metricDelta(
        "financial",
        "totalCost",
        "Total Cost",
        from.financialSummary.totalCost,
        to.financialSummary.totalCost,
        { isCurrency: true }
      )
    );
  }

  financialDeltas.push(
    metricDelta(
      "financial",
      "totalOrders",
      "Total Orders",
      from.financialSummary.totalOrders ?? from.salesSummary.totalOrders,
      to.financialSummary.totalOrders ?? to.salesSummary.totalOrders
    )
  );

  if (from.includeCost && to.includeCost) {
    financialDeltas.push(
      metricDelta(
        "financial",
        "grossProfit",
        "Gross Profit",
        from.financialSummary.grossProfit,
        to.financialSummary.grossProfit,
        { isCurrency: true }
      ),
      metricDelta(
        "financial",
        "profitMargin",
        "Gross Margin",
        from.financialSummary.profitMargin,
        to.financialSummary.profitMargin,
        { isPercent: true }
      ),
      metricDelta(
        "financial",
        "totalExpenses",
        "Expenses",
        from.financialSummary.totalExpenses,
        to.financialSummary.totalExpenses,
        { isCurrency: true }
      ),
      metricDelta(
        "financial",
        "netProfit",
        "Net Profit",
        from.financialSummary.netProfit,
        to.financialSummary.netProfit,
        { isCurrency: true }
      ),
      metricDelta(
        "financial",
        "netMargin",
        "Net Margin",
        from.financialSummary.netMargin,
        to.financialSummary.netMargin,
        { isPercent: true }
      )
    );
  }

  financialDeltas.push(
    metricDelta(
      "financial",
      "installmentCollected",
      "Amount Collected",
      from.financialSummary.installmentStats?.totalInstallmentPaid,
      to.financialSummary.installmentStats?.totalInstallmentPaid,
      { isCurrency: true }
    ),
    metricDelta(
      "financial",
      "installmentOutstanding",
      "Amount Receivable",
      from.financialSummary.installmentStats?.totalInstallmentOutstanding,
      to.financialSummary.installmentStats?.totalInstallmentOutstanding,
      { isCurrency: true }
    )
  );

  const inventoryLabels: Record<keyof InventorySnapshotSummary, string> = {
    totalProducts: "Total Products",
    totalCategories: "Total Categories",
    totalBrands: "Total Brands",
    totalStockOnHand: "Stock on Hand",
    totalStockValue: "Stock on Hand Value",
    totalStockCost: "Stock on Hand Cost",
    totalStockProfit: "Stock on Hand Profit",
    inStockCount: "In Stock",
    lowStockCount: "Low Stock",
    outOfStockCount: "Out of Stock",
  };

  const currencyInventoryKeys = new Set<keyof InventorySnapshotSummary>([
    "totalStockValue",
    "totalStockCost",
    "totalStockProfit",
  ]);

  const inventoryDeltas = (
    Object.keys(inventoryLabels) as Array<keyof InventorySnapshotSummary>
  ).map((key) =>
    metricDelta(
      "inventory",
      key,
      inventoryLabels[key],
      from.inventorySummary[key],
      to.inventorySummary[key],
      { isCurrency: currencyInventoryKeys.has(key) }
    )
  );

  return {
    from: {
      id: from.id,
      name: from.name,
      capturedAt: from.capturedAt,
      periodLabel: from.periodLabel,
    },
    to: {
      id: to.id,
      name: to.name,
      capturedAt: to.capturedAt,
      periodLabel: to.periodLabel,
    },
    sections: [
      { title: "Sales", deltas: salesDeltas },
      { title: "Financial", deltas: financialDeltas },
      { title: "Inventory", deltas: inventoryDeltas },
    ],
  };
}
