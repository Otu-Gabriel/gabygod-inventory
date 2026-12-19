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
import {
  getPeriodExpenseTotal,
  withOperatingExpenseMetrics,
} from "@/lib/expenses";
import { roundMoney } from "@/lib/utils";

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
  /** Contract total for completed (non-installment) sales. */
  fullPaymentRevenue?: number;
  /** Contract total for installment sales. */
  installmentRevenue?: number;
  fullPaymentOrders?: number;
  installmentOrders?: number;
  /** Down payments plus installment collections on those contracts. */
  installmentCollected?: number;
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
  totalExpenses?: number | null;
  netProfit?: number | null;
  netMargin?: number | null;
  totalOrders?: number;
  fullPaymentRevenue?: number;
  fullPaymentOrders?: number;
  installmentStats: FinancialInstallmentSnapshotSummary;
}

export interface CombinedSnapshotPayload {
  inventorySummary: InventorySnapshotSummary;
  salesSummary: SalesSnapshotSummary;
  financialSummary: FinancialSnapshotSummary;
  period: ResolvedSnapshotPeriod;
  includeCost: boolean;
}

export function buildSaleDateFilter(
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

export interface ReportDateRange {
  start?: Date;
  end?: Date;
}

export function parseReportDateRange(
  startDate?: string | null,
  endDate?: string | null
): ReportDateRange {
  const range: ReportDateRange = {};

  if (startDate && startDate.trim() !== "") {
    const parsedStart = new Date(startDate);
    if (!Number.isNaN(parsedStart.getTime())) {
      parsedStart.setHours(0, 0, 0, 0);
      range.start = parsedStart;
    }
  }

  if (endDate && endDate.trim() !== "") {
    const parsedEnd = new Date(endDate);
    if (!Number.isNaN(parsedEnd.getTime())) {
      parsedEnd.setHours(23, 59, 59, 999);
      range.end = parsedEnd;
    }
  }

  return range;
}

export function buildSaleDateFilterFromRange(
  organizationId: string,
  range: ReportDateRange,
  branchId?: string | null
): Prisma.SaleWhereInput {
  const branchPart =
    branchId != null && branchId !== ""
      ? { branchId }
      : {};

  if (!range.start && !range.end) {
    return { organizationId, ...branchPart };
  }

  return {
    organizationId,
    ...branchPart,
    saleDate: {
      ...(range.start ? { gte: range.start } : {}),
      ...(range.end ? { lte: range.end } : {}),
    },
  };
}

async function fetchSalesForPeriod(
  organizationId: string,
  period: ResolvedSnapshotPeriod,
  branchId?: string | null
) {
  const branchPart =
    branchId != null && branchId !== "" ? { branchId } : {};
  return prisma.sale.findMany({
    where: {
      ...buildSaleDateFilter(organizationId, period),
      ...branchPart,
    },
    include: {
      items: {
        include: {
          product: {
            include: {
              categoryRecord: { select: { name: true } },
            },
          },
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

export type ReportSale = Awaited<ReturnType<typeof fetchSalesForPeriod>>[number];

export async function fetchSalesForReport(
  organizationId: string,
  range: ReportDateRange,
  branchId?: string | null
) {
  return prisma.sale.findMany({
    where: buildSaleDateFilterFromRange(organizationId, range, branchId),
    include: {
      branch: { select: { id: true, name: true } },
      items: {
        include: {
          product: {
            include: {
              categoryRecord: { select: { name: true } },
            },
          },
        },
      },
      installmentPlan: {
        include: {
          payments: true,
        },
      },
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
    orderBy: {
      saleDate: "desc",
    },
  });
}

export function buildSalesReportBreakdown(sales: ReportSale[]) {
  const categoryMap = new Map<string, number>();
  const productMap = new Map<
    string,
    { name: string; quantity: number; revenue: number }
  >();
  const dailySalesMap = new Map<string, number>();
  const paymentMethodMap = new Map<string, number>();

  sales.forEach((sale) => {
    const dateKey = sale.saleDate.toISOString().split("T")[0];
    dailySalesMap.set(
      dateKey,
      (dailySalesMap.get(dateKey) || 0) + sale.totalAmount
    );

    const method = sale.paymentMethod || "cash";
    paymentMethodMap.set(
      method,
      (paymentMethodMap.get(method) || 0) + sale.totalAmount
    );

    const catalogSum = sale.items.reduce((sum, item) => sum + item.subtotal, 0);
    const allocatedRevenue = (subtotal: number) =>
      catalogSum > 0 ? (subtotal * sale.totalAmount) / catalogSum : 0;

    sale.items.forEach((item) => {
      const lineRevenue = allocatedRevenue(item.subtotal);
      const category =
        item.product.categoryRecord?.name || item.product.category;
      categoryMap.set(
        category,
        (categoryMap.get(category) || 0) + lineRevenue
      );

      const existing = productMap.get(item.productId) || {
        name: item.product.name,
        quantity: 0,
        revenue: 0,
      };
      productMap.set(item.productId, {
        name: item.product.name,
        quantity: existing.quantity + item.quantity,
        revenue: existing.revenue + lineRevenue,
      });
    });
  });

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  const dailySales = Array.from(dailySalesMap.entries())
    .map(([date, revenue]) => ({ date, revenue }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    categorySales: Array.from(categoryMap.entries()).map(([category, value]) => ({
      category,
      value,
    })),
    topProducts,
    dailySales,
    paymentMethods: Array.from(paymentMethodMap.entries()).map(
      ([method, value]) => ({ method, value })
    ),
  };
}

export function buildFinancialMonthlyBreakdown(
  sales: ReportSale[],
  includeCost: boolean,
  monthlyExpenses: Array<{ month: string; expenses: number }> = []
) {
  const monthlyMap = new Map<
    string,
    { revenue: number; cost: number; profit: number; expenses: number }
  >();

  sales.forEach((sale) => {
    const monthKey = `${sale.saleDate.getFullYear()}-${String(sale.saleDate.getMonth() + 1).padStart(2, "0")}`;
    const existing = monthlyMap.get(monthKey) || {
      revenue: 0,
      cost: 0,
      profit: 0,
      expenses: 0,
    };
    const saleRevenue = sale.totalAmount;
    const saleCost = includeCost
      ? sale.items.reduce((sum, item) => sum + saleItemLineCogs(item), 0)
      : 0;

    monthlyMap.set(monthKey, {
      revenue: existing.revenue + saleRevenue,
      cost: existing.cost + saleCost,
      profit: existing.profit + (includeCost ? saleRevenue - saleCost : 0),
      expenses: existing.expenses,
    });
  });

  for (const row of monthlyExpenses) {
    const existing = monthlyMap.get(row.month) || {
      revenue: 0,
      cost: 0,
      profit: 0,
      expenses: 0,
    };
    monthlyMap.set(row.month, {
      ...existing,
      expenses: existing.expenses + row.expenses,
    });
  }

  return Array.from(monthlyMap.entries())
    .map(([month, data]) => {
      const expenses = roundMoney(data.expenses);
      const netProfit = includeCost ? roundMoney(data.profit - expenses) : null;
      return {
        month,
        revenue: data.revenue,
        cost: includeCost ? data.cost : null,
        profit: includeCost ? data.profit : null,
        margin:
          includeCost
            ? data.revenue > 0
              ? Math.round((data.profit / data.revenue) * 10000) / 100
              : 0
            : null,
        expenses: includeCost ? expenses : null,
        netProfit,
        netMargin:
          includeCost && netProfit != null
            ? data.revenue > 0
              ? Math.round((netProfit / data.revenue) * 10000) / 100
              : 0
            : null,
      };
    })
    .sort((a, b) => a.month.localeCompare(b.month));
}

export function buildSalesSnapshotSummary(
  sales: Awaited<ReturnType<typeof fetchSalesForPeriod>>
): SalesSnapshotSummary {
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0);
  const totalOrders = sales.length;
  const averageOrderValue =
    totalOrders > 0 ? totalRevenue / totalOrders : 0;

  const installmentSales = sales.filter((sale) => Boolean(sale.installmentPlan));
  const installmentRevenue = installmentSales.reduce(
    (sum, sale) => sum + sale.totalAmount,
    0
  );
  const installmentCollected = installmentSales.reduce((sum, sale) => {
    if (!sale.installmentPlan) return sum;
    const paid = sale.installmentPlan.payments.reduce(
      (paymentSum, payment) => paymentSum + payment.paidAmount,
      0
    );
    return sum + sale.installmentPlan.downPayment + paid;
  }, 0);

  return {
    totalRevenue,
    totalOrders,
    averageOrderValue,
    fullPaymentRevenue: totalRevenue - installmentRevenue,
    installmentRevenue,
    fullPaymentOrders: totalOrders - installmentSales.length,
    installmentOrders: installmentSales.length,
    installmentCollected,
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
    includeCost && grossProfit != null
      ? totalRevenue > 0
        ? Math.round((grossProfit / totalRevenue) * 10000) / 100
        : 0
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
    return sum + sale.installmentPlan.downPayment + paid;
  }, 0);

  return {
    totalRevenue,
    totalCost,
    grossProfit,
    profitMargin,
    totalOrders: sales.length,
    fullPaymentRevenue: totalRevenue - totalInstallmentAmount,
    fullPaymentOrders: sales.length - installmentSales.length,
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
  capturedAt: Date = new Date(),
  branchId?: string | null
): Promise<CombinedSnapshotPayload> {
  const period = resolveSnapshotPeriod(periodInput, capturedAt);
  const range = { start: period.start ?? undefined, end: period.end };
  const [inventoryPayload, sales, totalExpenses] = await Promise.all([
    buildLiveInventorySnapshot(organizationId, includeCost, branchId),
    fetchSalesForPeriod(organizationId, period, branchId),
    getPeriodExpenseTotal(organizationId, range, branchId),
  ]);

  const financialSummary = withOperatingExpenseMetrics(
    buildFinancialSnapshotSummary(sales, includeCost),
    totalExpenses
  );

  return {
    inventorySummary: inventoryPayload.summary,
    salesSummary: buildSalesSnapshotSummary(sales),
    financialSummary,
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
  branchId?: string | null;
}) {
  const capturedAt = new Date();
  const payload = await buildCombinedSnapshotPayload(
    input.organizationId,
    input.periodInput,
    input.includeCost,
    capturedAt,
    input.branchId
  );

  return prisma.inventorySnapshot.create({
    data: {
      organizationId: input.organizationId,
      branchId: input.branchId || null,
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
