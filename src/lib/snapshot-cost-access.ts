import type {
  InventorySnapshotCategoryRow,
  InventorySnapshotLineData,
  InventorySnapshotSummary,
} from "@/lib/inventory-snapshot";
import type { FinancialSnapshotSummary } from "@/lib/report-snapshot";

export function viewerMaySeeSnapshotCost(
  capturedIncludeCost: boolean,
  canViewCost: boolean
) {
  return capturedIncludeCost && canViewCost;
}

export function redactInventorySnapshotSummary(
  summary: InventorySnapshotSummary,
  canViewCost: boolean
): InventorySnapshotSummary {
  if (canViewCost) return summary;
  return {
    ...summary,
    totalStockCost: null,
    totalStockProfit: null,
  };
}

export function redactInventorySnapshotLine(
  line: InventorySnapshotLineData,
  canViewCost: boolean
): InventorySnapshotLineData {
  if (canViewCost) return line;
  return { ...line, cost: null, stockCost: null };
}

export function redactInventorySnapshotCategory(
  row: InventorySnapshotCategoryRow,
  canViewCost: boolean
): InventorySnapshotCategoryRow {
  if (canViewCost) return row;
  return { ...row, cost: null };
}

export function redactFinancialSnapshotSummary(
  summary: FinancialSnapshotSummary | null,
  canViewCost: boolean
): FinancialSnapshotSummary | null {
  if (!summary || canViewCost) return summary;
  return {
    ...summary,
    totalCost: null,
    grossProfit: null,
    profitMargin: null,
    totalExpenses: null,
    netProfit: null,
    netMargin: null,
  };
}
