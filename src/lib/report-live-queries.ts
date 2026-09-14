import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/utils";
import type {
  FinancialSnapshotSummary,
  ReportDateRange,
  SalesSnapshotSummary,
} from "@/lib/report-snapshot";
import { buildSaleDateFilterFromRange } from "@/lib/report-snapshot";
import { productStockCostValue } from "@/lib/product-variations";

function saleDateWhereSql(organizationId: string, range: ReportDateRange) {
  const parts: Prisma.Sql[] = [
    Prisma.sql`s."organizationId" = ${organizationId}`,
  ];
  if (range.start) {
    parts.push(Prisma.sql`s."saleDate" >= ${range.start}`);
  }
  if (range.end) {
    parts.push(Prisma.sql`s."saleDate" <= ${range.end}`);
  }
  return Prisma.join(parts, " AND ");
}

function saleItemDateWhereSql(organizationId: string, range: ReportDateRange) {
  const parts: Prisma.Sql[] = [
    Prisma.sql`s."organizationId" = ${organizationId}`,
  ];
  if (range.start) {
    parts.push(Prisma.sql`s."saleDate" >= ${range.start}`);
  }
  if (range.end) {
    parts.push(Prisma.sql`s."saleDate" <= ${range.end}`);
  }
  return Prisma.join(parts, " AND ");
}

export async function getLiveSalesReport(
  organizationId: string,
  range: ReportDateRange
) {
  const saleWhere = buildSaleDateFilterFromRange(organizationId, range);
  const saleSql = saleDateWhereSql(organizationId, range);
  const itemSql = saleItemDateWhereSql(organizationId, range);

  const [
    summaryAgg,
    categoryRows,
    topProductRows,
    dailyRows,
    paymentRows,
  ] = await Promise.all([
    prisma.sale.aggregate({
      where: saleWhere,
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.$queryRaw<Array<{ category: string; value: number }>>`
      SELECT COALESCE(c.name, p.category) AS category,
             COALESCE(SUM(si.subtotal), 0)::float AS value
      FROM "SaleItem" si
      INNER JOIN "Sale" s ON s.id = si."saleId"
      INNER JOIN "Product" p ON p.id = si."productId"
      LEFT JOIN "Category" c ON c.id = p."categoryId"
      WHERE ${itemSql}
      GROUP BY COALESCE(c.name, p.category)
      ORDER BY value DESC
    `,
    prisma.$queryRaw<
      Array<{ name: string; quantity: number; revenue: number }>
    >`
      SELECT p.name AS name,
             COALESCE(SUM(si.quantity), 0)::float AS quantity,
             COALESCE(SUM(si.subtotal), 0)::float AS revenue
      FROM "SaleItem" si
      INNER JOIN "Sale" s ON s.id = si."saleId"
      INNER JOIN "Product" p ON p.id = si."productId"
      WHERE ${itemSql}
      GROUP BY p.id, p.name
      ORDER BY revenue DESC
      LIMIT 10
    `,
    prisma.$queryRaw<Array<{ date: string; revenue: number }>>`
      SELECT to_char(s."saleDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
             COALESCE(SUM(s."totalAmount"), 0)::float AS revenue
      FROM "Sale" s
      WHERE ${saleSql}
      GROUP BY to_char(s."saleDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD')
      ORDER BY date ASC
    `,
    prisma.$queryRaw<Array<{ method: string; value: number }>>`
      SELECT COALESCE(s."paymentMethod", 'cash') AS method,
             COALESCE(SUM(s."totalAmount"), 0)::float AS value
      FROM "Sale" s
      WHERE ${saleSql}
      GROUP BY COALESCE(s."paymentMethod", 'cash')
    `,
  ]);

  const totalRevenue = summaryAgg._sum.totalAmount ?? 0;
  const totalOrders = summaryAgg._count._all;
  const summary: SalesSnapshotSummary = {
    totalRevenue,
    totalOrders,
    averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0,
  };

  return {
    summary,
    categorySales: categoryRows.map((row) => ({
      category: row.category,
      value: Number(row.value),
    })),
    topProducts: topProductRows.map((row) => ({
      name: row.name,
      quantity: Number(row.quantity),
      revenue: Number(row.revenue),
    })),
    dailySales: dailyRows.map((row) => ({
      date: row.date,
      revenue: Number(row.revenue),
    })),
    paymentMethods: paymentRows.map((row) => ({
      method: row.method,
      value: Number(row.value),
    })),
  };
}

export async function getLiveFinancialReport(
  organizationId: string,
  range: ReportDateRange,
  includeCost: boolean
): Promise<{
  summary: FinancialSnapshotSummary;
  monthlyBreakdown: Array<{
    month: string;
    revenue: number;
    cost: number | null;
    profit: number | null;
    margin: number | null;
  }>;
}> {
  const saleWhere = buildSaleDateFilterFromRange(organizationId, range);
  const saleSql = saleDateWhereSql(organizationId, range);

  const [saleAgg, costRow, installmentRow, monthlyRows] = await Promise.all([
    prisma.sale.aggregate({
      where: saleWhere,
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    includeCost
      ? prisma.$queryRaw<Array<{ cost: number }>>`
          SELECT COALESCE(SUM(COALESCE(si."lineCOGS", 0)), 0)::float AS cost
          FROM "SaleItem" si
          INNER JOIN "Sale" s ON s.id = si."saleId"
          WHERE ${saleSql}
        `
      : Promise.resolve([{ cost: 0 }]),
    prisma.$queryRaw<
      Array<{
        installmentCount: number;
        totalInstallmentAmount: number;
        totalInstallmentPaid: number;
      }>
    >`
      SELECT COUNT(*)::int AS "installmentCount",
             COALESCE(SUM(s."totalAmount"), 0)::float AS "totalInstallmentAmount",
             COALESCE(SUM(pay.paid), 0)::float AS "totalInstallmentPaid"
      FROM "Sale" s
      INNER JOIN "InstallmentPlan" ip ON ip."saleId" = s.id
      LEFT JOIN (
        SELECT "installmentPlanId", SUM("paidAmount") AS paid
        FROM "InstallmentPayment"
        GROUP BY "installmentPlanId"
      ) pay ON pay."installmentPlanId" = ip.id
      WHERE ${saleSql}
    `,
    prisma.$queryRaw<
      Array<{ month: string; revenue: number; cost: number }>
    >`
      SELECT to_char(s."saleDate", 'YYYY-MM') AS month,
             COALESCE(SUM(s."totalAmount"), 0)::float AS revenue,
             COALESCE(SUM(item_cost.cost), 0)::float AS cost
      FROM "Sale" s
      LEFT JOIN (
        SELECT si."saleId", SUM(COALESCE(si."lineCOGS", 0)) AS cost
        FROM "SaleItem" si
        GROUP BY si."saleId"
      ) item_cost ON item_cost."saleId" = s.id
      WHERE ${saleSql}
      GROUP BY to_char(s."saleDate", 'YYYY-MM')
      ORDER BY month ASC
    `,
  ]);

  const totalRevenue = saleAgg._sum.totalAmount ?? 0;
  const totalCost = includeCost ? Number(costRow[0]?.cost ?? 0) : null;
  const grossProfit =
    includeCost && totalCost != null ? totalRevenue - totalCost : null;
  const profitMargin =
    includeCost && grossProfit != null
      ? totalRevenue > 0
        ? Math.round((grossProfit / totalRevenue) * 10000) / 100
        : 0
      : null;

  const installment = installmentRow[0];
  const totalInstallmentAmount = Number(
    installment?.totalInstallmentAmount ?? 0
  );
  const totalInstallmentPaid = Number(installment?.totalInstallmentPaid ?? 0);

  return {
    summary: {
      totalRevenue,
      totalCost,
      grossProfit,
      profitMargin,
      installmentStats: {
        totalInstallmentAmount,
        totalInstallmentPaid,
        totalInstallmentOutstanding:
          totalInstallmentAmount - totalInstallmentPaid,
        installmentCount: Number(installment?.installmentCount ?? 0),
      },
    },
    monthlyBreakdown: monthlyRows.map((row) => {
      const revenue = Number(row.revenue);
      const cost = Number(row.cost);
      const profit = includeCost ? revenue - cost : 0;
      return {
        month: row.month,
        revenue,
        cost: includeCost ? cost : null,
        profit: includeCost ? profit : null,
        margin:
          includeCost
            ? revenue > 0
              ? Math.round((profit / revenue) * 10000) / 100
              : 0
            : null,
      };
    }),
  };
}

export async function getLiveInventoryReport(
  organizationId: string,
  range: ReportDateRange,
  canViewProductCost: boolean
) {
  const itemSql = saleItemDateWhereSql(organizationId, range);

  const [products, totalCategories, totalBrands, mostSoldRows] =
    await Promise.all([
      prisma.product.findMany({
        where: { organizationId },
        select: {
          id: true,
          name: true,
          stock: true,
          minStock: true,
          price: true,
          cost: true,
          variations: true,
          category: true,
          categoryRecord: { select: { name: true } },
        },
      }),
      prisma.category.count({ where: { organizationId } }),
      prisma.brand.count({ where: { organizationId } }),
      prisma.$queryRaw<
        Array<{ name: string; quantity: number; revenue: number }>
      >`
        SELECT p.name AS name,
               COALESCE(SUM(si.quantity), 0)::float AS quantity,
               COALESCE(SUM(si.subtotal), 0)::float AS revenue
        FROM "SaleItem" si
        INNER JOIN "Sale" s ON s.id = si."saleId"
        INNER JOIN "Product" p ON p.id = si."productId"
        WHERE ${itemSql}
        GROUP BY p.id, p.name
        ORDER BY quantity DESC
        LIMIT 10
      `,
    ]);

  const totalProducts = products.length;
  const totalStockOnHand = products.reduce(
    (sum, p) => sum + Math.max(0, p.stock),
    0
  );
  const totalStockValue = products.reduce(
    (sum, p) => sum + p.price * p.stock,
    0
  );
  const totalStockCost = canViewProductCost
    ? products.reduce((sum, p) => sum + productStockCostValue(p), 0)
    : null;
  const totalStockProfit =
    canViewProductCost && totalStockCost != null
      ? totalStockValue - totalStockCost
      : null;

  const inStockItems = products.filter((p) => p.stock > p.minStock);
  const lowStockItems = products.filter(
    (p) => p.stock > 0 && p.stock <= p.minStock
  );
  const outOfStockItems = products.filter((p) => p.stock === 0);

  const categoryMap = new Map<string, { count: number; value: number }>();
  products.forEach((product) => {
    const category = product.categoryRecord?.name || product.category;
    const existing = categoryMap.get(category) || { count: 0, value: 0 };
    categoryMap.set(category, {
      count: existing.count + 1,
      value: existing.value + product.price * product.stock,
    });
  });

  return {
    canViewProductCost,
    summary: {
      totalProducts,
      totalStockOnHand,
      totalStockValue,
      totalStockCost,
      totalStockProfit,
      inStockCount: inStockItems.length,
      lowStockCount: lowStockItems.length,
      outOfStockCount: outOfStockItems.length,
      totalCategories,
      totalBrands,
    },
    categoryBreakdown: Array.from(categoryMap.entries()).map(
      ([category, data]) => ({
        category,
        ...data,
      })
    ),
    lowStockItems: lowStockItems.map((p) => ({
      id: p.id,
      name: p.name,
      stock: p.stock,
      minStock: p.minStock,
      category: p.categoryRecord?.name || p.category,
    })),
    mostSoldProducts: mostSoldRows.map((row) => ({
      name: row.name,
      quantity: Number(row.quantity),
      revenue: Number(row.revenue),
    })),
  };
}

export async function getTodayCategorySales(organizationId: string) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const rows = await prisma.$queryRaw<
    Array<{ category: string; value: number }>
  >`
    SELECT COALESCE(c.name, p.category) AS category,
           COALESCE(SUM(si.subtotal), 0)::float AS value
    FROM "SaleItem" si
    INNER JOIN "Sale" s ON s.id = si."saleId"
    INNER JOIN "Product" p ON p.id = si."productId"
    LEFT JOIN "Category" c ON c.id = p."categoryId"
    WHERE s."organizationId" = ${organizationId}
      AND s.status IN ('completed', 'installment')
      AND s."saleDate" >= ${todayStart}
      AND s."saleDate" <= ${todayEnd}
    GROUP BY COALESCE(c.name, p.category)
  `;

  const mapped = rows.map((row) => ({
    category: row.category,
    value: Number(row.value),
  }));
  const total = mapped.reduce((sum, row) => sum + row.value, 0);

  return mapped
    .map((row) => ({
      ...row,
      percentage: total > 0 ? Math.round((row.value / total) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

export async function getDayGrossProfit(
  organizationId: string,
  dayStart: Date,
  dayEnd: Date
): Promise<number> {
  const result = await prisma.$queryRaw<Array<{ profit: number }>>`
    SELECT COALESCE(SUM(si.subtotal - COALESCE(si."lineCOGS", 0)), 0)::float AS profit
    FROM "SaleItem" si
    INNER JOIN "Sale" s ON s.id = si."saleId"
    WHERE s."organizationId" = ${organizationId}
      AND s.status IN ('completed', 'installment')
      AND s."saleDate" >= ${dayStart} AND s."saleDate" <= ${dayEnd}
  `;
  return Number(result[0]?.profit ?? 0);
}

export async function getTodayPaymentMix(
  organizationId: string,
  dayStart: Date,
  dayEnd: Date
) {
  const rows = await prisma.$queryRaw<Array<{ method: string; amount: number }>>`
    WITH today_sales AS (
      SELECT s.id, s."totalAmount", s."paymentMethod"
      FROM "Sale" s
      WHERE s."organizationId" = ${organizationId}
        AND s.status IN ('completed', 'installment')
        AND s."saleDate" >= ${dayStart}
        AND s."saleDate" <= ${dayEnd}
    ),
    pay AS (
      SELECT sp."saleId", sp.method, SUM(sp.amount) AS amount
      FROM "SalePayment" sp
      INNER JOIN today_sales ts ON ts.id = sp."saleId"
      WHERE sp.amount > 0
      GROUP BY sp."saleId", sp.method
    ),
    has_pay AS (
      SELECT DISTINCT "saleId" FROM pay
    )
    SELECT method, SUM(amount)::float AS amount
    FROM (
      SELECT p.method, p.amount
      FROM pay p
      UNION ALL
      SELECT ts."paymentMethod" AS method, ts."totalAmount" AS amount
      FROM today_sales ts
      LEFT JOIN has_pay hp ON hp."saleId" = ts.id
      WHERE hp."saleId" IS NULL
        AND ts."paymentMethod" IS NOT NULL
        AND ts."paymentMethod" <> 'split'
    ) mixed
    GROUP BY method
  `;

  return roundPaymentMix(
    rows.map((row) => ({ method: row.method, amount: Number(row.amount) }))
  );
}

export function roundPaymentMix(
  rows: Array<{ method: string; amount: number }>
) {
  return rows
    .map((row) => ({
      method: row.method,
      amount: roundMoney(Number(row.amount)),
    }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}
