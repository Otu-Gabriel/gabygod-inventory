import { Prisma, ReportSnapshotType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { saleItemLineCogs } from "@/lib/product-variations";
import {
  buildLiveInventorySnapshot,
  type InventorySnapshotSummary,
} from "@/lib/inventory-snapshot";
import {
  defaultCombinedSnapshotName,
  resolveSnapshotPeriod,
  type ResolvedSnapshotPeriod,
  type SnapshotPeriodInput,
} from "@/lib/snapshot-period";

export {
  defaultCombinedSnapshotName,
  resolveSnapshotPeriod,
  type ResolvedSnapshotPeriod,
  type SnapshotPeriodInput,
} from "@/lib/snapshot-period";

export interface SalesSnapshotSummary {
  totalRevenue: number;
  totalOrders: number;
  averageOrderValue: number;
}

export interface FinancialInstallmentSnapshotSummary {
  totalInstallmentAmount: number;
  totalInstallmentPaid: number;
  totalInstallmentOutstanding: number;
  installmentCount: number;
}

export interface FinancialSnapshotSummary {
  totalRevenue: number;
  totalCost: number | null;
  grossProfit: number | null;
  profitMargin: number | null;
  installmentStats: FinancialInstallmentSnapshotSummary;
}

export interface CombinedSnapshotPayload {
  inventorySummary: InventorySnapshotSummary;
  salesSummary: SalesSnapshotSummary;
  financialSummary: FinancialSnapshotSummary;
  period: ResolvedSnapshotPeriod;
  includeCost: boolean;
}

function buildSaleDateFilter(
  organizationId: string,
  period: ResolvedSnapshotPeriod
): Prisma.SaleWhereInput {
  return {
    organizationId,
    saleDate: {
      ...(period.start ? { gte: period.start } : {}),
      lte: period.end,
    },
  };
}

async function fetchSalesForPeriod(
  organizationId: string,
  period: ResolvedSnapshotPeriod
) {
  return prisma.sale.findMany({
    where: buildSaleDateFilter(organizationId, period),
    include: {
      items: {
        include: {
          product: true,
        },
      },
      installmentPlan: {
        include: {
          payments: true,
        },
      },
    },
  });
}

export function buildSalesSnapshotSummary(
  sales: Awaited<ReturnType<typeof fetchSalesForPeriod>>
): SalesSnapshotSummary {
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0);
  const totalOrders = sales.length;
  const averageOrderValue =
    totalOrders > 0 ? totalRevenue / totalOrders : 0;

  return {
    totalRevenue,
    totalOrders,
    averageOrderValue,
  };
}

export function buildFinancialSnapshotSummary(
  sales: Awaited<ReturnType<typeof fetchSalesForPeriod>>,
  includeCost: boolean
): FinancialSnapshotSummary {
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0);

  const totalCost = includeCost
    ? sales.reduce((sum, sale) => {
        const saleCost = sale.items.reduce(
          (itemSum, item) => itemSum + saleItemLineCogs(item),
          0
        );
        return sum + saleCost;
      }, 0)
    : null;

  const grossProfit =
    includeCost && totalCost != null ? totalRevenue - totalCost : null;
  const profitMargin =
    includeCost && grossProfit != null && totalRevenue > 0
      ? Math.round((grossProfit / totalRevenue) * 10000) / 100
      : null;

  const installmentSales = sales.filter((sale) => sale.installmentPlan);
  const totalInstallmentAmount = installmentSales.reduce(
    (sum, sale) => sum + sale.totalAmount,
    0
  );
  const totalInstallmentPaid = installmentSales.reduce((sum, sale) => {
    if (!sale.installmentPlan) return sum;
    const paid = sale.installmentPlan.payments.reduce(
      (paymentSum, payment) => paymentSum + payment.paidAmount,
      0
    );
    return sum + paid;
  }, 0);

  return {
    totalRevenue,
    totalCost,
    grossProfit,
    profitMargin,
    installmentStats: {
      totalInstallmentAmount,
      totalInstallmentPaid,
      totalInstallmentOutstanding:
        totalInstallmentAmount - totalInstallmentPaid,
      installmentCount: installmentSales.length,
    },
  };
}

export async function buildCombinedSnapshotPayload(
  organizationId: string,
  periodInput: SnapshotPeriodInput,
  includeCost: boolean,
  capturedAt: Date = new Date()
): Promise<CombinedSnapshotPayload> {
  const period = resolveSnapshotPeriod(periodInput, capturedAt);
  const [inventoryPayload, sales] = await Promise.all([
    buildLiveInventorySnapshot(organizationId, includeCost),
    fetchSalesForPeriod(organizationId, period),
  ]);

  return {
    inventorySummary: inventoryPayload.summary,
    salesSummary: buildSalesSnapshotSummary(sales),
    financialSummary: buildFinancialSnapshotSummary(sales, includeCost),
    period,
    includeCost,
  };
}

export const COMBINED_SNAPSHOT_SCHEMA_VERSION = 1;

export async function createCombinedSnapshot(input: {
  organizationId: string;
  createdById: string;
  name: string;
  note?: string | null;
  includeCost: boolean;
  periodInput: SnapshotPeriodInput;
}) {
  const capturedAt = new Date();
  const payload = await buildCombinedSnapshotPayload(
    input.organizationId,
    input.periodInput,
    input.includeCost,
    capturedAt
  );

  return prisma.inventorySnapshot.create({
    data: {
      organizationId: input.organizationId,
      name: input.name.trim(),
      note: input.note?.trim() || null,
      createdById: input.createdById,
      snapshotType: ReportSnapshotType.COMBINED,
      capturedAt,
      periodStart: payload.period.start,
      periodEnd: payload.period.end,
      periodLabel: payload.period.label,
      schemaVersion: COMBINED_SNAPSHOT_SCHEMA_VERSION,
      includeCost: input.includeCost,
      summary: payload.inventorySummary as unknown as Prisma.InputJsonValue,
      categoryBreakdown: [] as unknown as Prisma.InputJsonValue,
      salesSummary: payload.salesSummary as unknown as Prisma.InputJsonValue,
      financialSummary:
        payload.financialSummary as unknown as Prisma.InputJsonValue,
    },
    include: {
      createdBy: { select: { id: true, name: true, email: true } },
      _count: { select: { lines: true } },
    },
  });
}

export function isCombinedSnapshot(snapshotType: ReportSnapshotType) {
  return snapshotType === ReportSnapshotType.COMBINED;
}

export function isInventorySnapshot(snapshotType: ReportSnapshotType) {
  return snapshotType === ReportSnapshotType.INVENTORY;
}
