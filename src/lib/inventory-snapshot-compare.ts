import type {
  InventorySnapshotCategoryRow,
  InventorySnapshotLineData,
  InventorySnapshotSummary,
} from "@/lib/inventory-snapshot";

export interface SnapshotCompareSide {
  id: string;
  name: string;
  capturedAt: string;
  isLive?: boolean;
  summary: InventorySnapshotSummary;
  categoryBreakdown: InventorySnapshotCategoryRow[];
  lines: InventorySnapshotLineData[];
  includeCost: boolean;
}

export interface SnapshotSummaryDelta {
  key: keyof InventorySnapshotSummary;
  label: string;
  from: number | null;
  to: number | null;
  delta: number | null;
  isCurrency?: boolean;
}

export interface SnapshotCategoryDelta {
  category: string;
  fromValue: number;
  toValue: number;
  valueDelta: number;
  fromUnits: number;
  toUnits: number;
  unitsDelta: number;
  fromCount: number;
  toCount: number;
  countDelta: number;
}

export interface SnapshotLineDelta {
  key: string;
  productId: string | null;
  sku: string;
  name: string;
  category: string;
  changeType: "added" | "removed" | "changed" | "unchanged";
  fromStock: number | null;
  toStock: number | null;
  stockDelta: number | null;
  fromValue: number | null;
  toValue: number | null;
  valueDelta: number | null;
}

const SUMMARY_LABELS: Record<keyof InventorySnapshotSummary, string> = {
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

const CURRENCY_KEYS = new Set<keyof InventorySnapshotSummary>([
  "totalStockValue",
  "totalStockCost",
  "totalStockProfit",
]);

function lineKey(line: {
  productId: string | null;
  sku: string;
  name: string;
}) {
  return line.productId ?? line.sku ?? line.name;
}

export function compareInventorySnapshots(
  from: SnapshotCompareSide,
  to: SnapshotCompareSide
) {
  const summaryDeltas: SnapshotSummaryDelta[] = (
    Object.keys(SUMMARY_LABELS) as Array<keyof InventorySnapshotSummary>
  ).map((key) => {
    const fromValue = from.summary[key];
    const toValue = to.summary[key];
    const delta =
      fromValue != null && toValue != null ? toValue - fromValue : null;
    return {
      key,
      label: SUMMARY_LABELS[key],
      from: fromValue ?? null,
      to: toValue ?? null,
      delta,
      isCurrency: CURRENCY_KEYS.has(key),
    };
  });

  const fromCategoryMap = new Map(
    from.categoryBreakdown.map((row) => [row.category, row])
  );
  const toCategoryMap = new Map(
    to.categoryBreakdown.map((row) => [row.category, row])
  );
  const categories = Array.from(
    new Set([
      ...from.categoryBreakdown.map((row) => row.category),
      ...to.categoryBreakdown.map((row) => row.category),
    ])
  ).sort();

  const categoryDeltas: SnapshotCategoryDelta[] = categories.map((category) => {
    const fromRow = fromCategoryMap.get(category);
    const toRow = toCategoryMap.get(category);
    const fromValue = fromRow?.value ?? 0;
    const toValue = toRow?.value ?? 0;
    const fromUnits = fromRow?.units ?? 0;
    const toUnits = toRow?.units ?? 0;
    const fromCount = fromRow?.count ?? 0;
    const toCount = toRow?.count ?? 0;
    return {
      category,
      fromValue,
      toValue,
      valueDelta: toValue - fromValue,
      fromUnits,
      toUnits,
      unitsDelta: toUnits - fromUnits,
      fromCount,
      toCount,
      countDelta: toCount - fromCount,
    };
  });

  const fromLineMap = new Map(from.lines.map((line) => [lineKey(line), line]));
  const toLineMap = new Map(to.lines.map((line) => [lineKey(line), line]));
  const keys = Array.from(
    new Set([...Array.from(fromLineMap.keys()), ...Array.from(toLineMap.keys())])
  );

  const lineDeltas: SnapshotLineDelta[] = keys
    .map((key) => {
      const fromLine = fromLineMap.get(key);
      const toLine = toLineMap.get(key);
      const base = toLine ?? fromLine!;

      let changeType: SnapshotLineDelta["changeType"] = "unchanged";
      if (!fromLine) changeType = "added";
      else if (!toLine) changeType = "removed";
      else if (
        fromLine.stock !== toLine.stock ||
        fromLine.stockValue !== toLine.stockValue
      ) {
        changeType = "changed";
      }

      const fromStock = fromLine?.stock ?? null;
      const toStock = toLine?.stock ?? null;
      const fromValue = fromLine?.stockValue ?? null;
      const toValue = toLine?.stockValue ?? null;

      return {
        key,
        productId: base.productId,
        sku: base.sku,
        name: base.name,
        category: base.category,
        changeType,
        fromStock,
        toStock,
        stockDelta:
          fromStock != null && toStock != null ? toStock - fromStock : null,
        fromValue,
        toValue,
        valueDelta:
          fromValue != null && toValue != null ? toValue - fromValue : null,
      };
    })
    .sort((a, b) => {
      const priority = { removed: 0, added: 1, changed: 2, unchanged: 3 };
      const diff = priority[a.changeType] - priority[b.changeType];
      if (diff !== 0) return diff;
      return Math.abs(b.valueDelta ?? 0) - Math.abs(a.valueDelta ?? 0);
    });

  return {
    from: {
      id: from.id,
      name: from.name,
      capturedAt: from.capturedAt,
      isLive: from.isLive ?? false,
    },
    to: {
      id: to.id,
      name: to.name,
      capturedAt: to.capturedAt,
      isLive: to.isLive ?? false,
    },
    summaryDeltas,
    categoryDeltas,
    lineDeltas,
    changedLineCount: lineDeltas.filter((line) => line.changeType !== "unchanged")
      .length,
  };
}
