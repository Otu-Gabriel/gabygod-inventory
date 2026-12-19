import {
  InventorySnapshotLineStatus,
  Permission,
  Prisma,
  ReportSnapshotType,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { mergeProductsWithBranch } from "@/lib/branch-inventory";
import {
  derivePrimaryCostFromVariations,
  getProductVariations,
} from "@/lib/product-variations";

export const INVENTORY_SNAPSHOT_SCHEMA_VERSION = 1;

export interface InventorySnapshotSummary {
  totalProducts: number;
  totalCategories: number;
  totalBrands: number;
  totalStockOnHand: number;
  totalStockValue: number;
  totalStockCost: number | null;
  totalStockProfit: number | null;
  inStockCount: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface InventorySnapshotCategoryRow {
  category: string;
  count: number;
  units: number;
  value: number;
  cost: number | null;
}

export interface InventorySnapshotLineData {
  productId: string | null;
  sku: string;
  name: string;
  category: string;
  brandName: string | null;
  stock: number;
  minStock: number;
  price: number;
  cost: number | null;
  unit: string;
  stockValue: number;
  stockCost: number | null;
  status: InventorySnapshotLineStatus;
}

export interface LiveInventorySnapshotPayload {
  summary: InventorySnapshotSummary;
  categoryBreakdown: InventorySnapshotCategoryRow[];
  lines: InventorySnapshotLineData[];
  includeCost: boolean;
}

export function deriveStockStatus(
  stock: number,
  minStock: number
): InventorySnapshotLineStatus {
  if (stock === 0) return InventorySnapshotLineStatus.OUT_OF_STOCK;
  if (stock <= minStock) return InventorySnapshotLineStatus.LOW_STOCK;
  return InventorySnapshotLineStatus.IN_STOCK;
}

function unitCostFromProduct(product: {
  cost: number | null;
  variations: Prisma.JsonValue;
}): number | null {
  const variations = getProductVariations(product);
  const cost = derivePrimaryCostFromVariations(variations, product.cost);
  return cost > 0 || product.cost != null ? cost : null;
}

export async function buildLiveInventorySnapshot(
  organizationId: string,
  includeCost: boolean,
  branchId?: string | null
): Promise<LiveInventorySnapshotPayload> {
  const [catalogProducts, totalCategories, totalBrands] = await Promise.all([
    prisma.product.findMany({
      where: { organizationId },
      include: {
        brand: { select: { name: true } },
        categoryRecord: { select: { name: true } },
      },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.category.count({ where: { organizationId } }),
    prisma.brand.count({ where: { organizationId } }),
  ]);

  const products =
    branchId != null && branchId !== ""
      ? await mergeProductsWithBranch(branchId, catalogProducts)
      : catalogProducts;

  const lines: InventorySnapshotLineData[] = products.map((product) => {
    const stock = Math.max(0, product.stock);
    const stockValue = product.price * stock;
    const unitCost = includeCost ? unitCostFromProduct(product) : null;
    const stockCost =
      includeCost && unitCost != null ? unitCost * stock : null;

    return {
      productId: product.id,
      sku: product.sku,
      name: product.name,
      category: product.categoryRecord?.name || product.category,
      brandName: product.brand?.name ?? null,
      stock,
      minStock: product.minStock,
      price: product.price,
      cost: unitCost,
      unit: product.unit,
      stockValue,
      stockCost,
      status: deriveStockStatus(stock, product.minStock),
    };
  });

  const totalStockOnHand = lines.reduce((sum, line) => sum + line.stock, 0);
  const totalStockValue = lines.reduce((sum, line) => sum + line.stockValue, 0);
  const totalStockCost = includeCost
    ? lines.reduce((sum, line) => sum + (line.stockCost ?? 0), 0)
    : null;
  const totalStockProfit =
    includeCost && totalStockCost != null
      ? totalStockValue - totalStockCost
      : null;

  const inStockCount = lines.filter(
    (line) => line.status === InventorySnapshotLineStatus.IN_STOCK
  ).length;
  const lowStockCount = lines.filter(
    (line) => line.status === InventorySnapshotLineStatus.LOW_STOCK
  ).length;
  const outOfStockCount = lines.filter(
    (line) => line.status === InventorySnapshotLineStatus.OUT_OF_STOCK
  ).length;

  const categoryMap = new Map<string, InventorySnapshotCategoryRow>();
  for (const line of lines) {
    const existing = categoryMap.get(line.category) ?? {
      category: line.category,
      count: 0,
      units: 0,
      value: 0,
      cost: includeCost ? 0 : null,
    };
    categoryMap.set(line.category, {
      category: line.category,
      count: existing.count + 1,
      units: existing.units + line.stock,
      value: existing.value + line.stockValue,
      cost:
        includeCost && existing.cost != null
          ? existing.cost + (line.stockCost ?? 0)
          : null,
    });
  }

  const summary: InventorySnapshotSummary = {
    totalProducts: products.length,
    totalCategories,
    totalBrands,
    totalStockOnHand,
    totalStockValue,
    totalStockCost,
    totalStockProfit,
    inStockCount,
    lowStockCount,
    outOfStockCount,
  };

  return {
    summary,
    categoryBreakdown: Array.from(categoryMap.values()).sort((a, b) =>
      a.category.localeCompare(b.category)
    ),
    lines,
    includeCost,
  };
}

export async function createInventorySnapshot(input: {
  organizationId: string;
  createdById: string;
  name: string;
  note?: string | null;
  includeCost: boolean;
  branchId?: string | null;
}) {
  const payload = await buildLiveInventorySnapshot(
    input.organizationId,
    input.includeCost,
    input.branchId
  );

  return prisma.inventorySnapshot.create({
    data: {
      organizationId: input.organizationId,
      branchId: input.branchId || null,
      name: input.name.trim(),
      note: input.note?.trim() || null,
      createdById: input.createdById,
      snapshotType: ReportSnapshotType.INVENTORY,
      schemaVersion: INVENTORY_SNAPSHOT_SCHEMA_VERSION,
      includeCost: input.includeCost,
      summary: payload.summary as unknown as Prisma.InputJsonValue,
      categoryBreakdown:
        payload.categoryBreakdown as unknown as Prisma.InputJsonValue,
      lines: {
        create: payload.lines.map((line) => ({
          productId: line.productId,
          sku: line.sku,
          name: line.name,
          category: line.category,
          brandName: line.brandName,
          stock: line.stock,
          minStock: line.minStock,
          price: line.price,
          cost: line.cost,
          unit: line.unit,
          stockValue: line.stockValue,
          stockCost: line.stockCost,
          status: line.status,
        })),
      },
    },
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      _count: { select: { lines: true } },
    },
  });
}

export function userCanViewSnapshots(permissions: Permission[]) {
  return (
    permissions.includes(Permission.FULL_ACCESS) ||
    permissions.includes(Permission.VIEW_INVENTORY_SNAPSHOTS)
  );
}

export function userCanCreateSnapshot(permissions: Permission[]) {
  return (
    permissions.includes(Permission.FULL_ACCESS) ||
    permissions.includes(Permission.CREATE_INVENTORY_SNAPSHOT)
  );
}

export function userCanDeleteSnapshot(permissions: Permission[]) {
  return (
    permissions.includes(Permission.FULL_ACCESS) ||
    permissions.includes(Permission.DELETE_INVENTORY_SNAPSHOT)
  );
}
