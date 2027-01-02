import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/utils";
import { roundPaymentMix } from "@/lib/payment-mix";
import { withDbRetry } from "@/lib/db-retry";
import type {
  FinancialSnapshotSummary,
  ReportDateRange,
  SalesSnapshotSummary,
} from "@/lib/report-snapshot";
import { buildSaleDateFilterFromRange } from "@/lib/report-snapshot";
import { saleBranchSql } from "@/lib/branch-sql";
import { productStockCostValue } from "@/lib/product-variations";
import {
  branchProductPriceSelectSql,
  consolidatedBranchProductJoinSql,
} from "@/lib/branch-inventory-sql";
import {
  getMonthlyExpenseTotals,
  getPeriodExpenseTotal,
  withOperatingExpenseMetrics,
} from "@/lib/expenses";

function saleDateWhereSql(
  organizationId: string,
  range: ReportDateRange,
  branchId?: string | null
) {
  const parts: Prisma.Sql[] = [
    Prisma.sql`s."organizationId" = ${organizationId}`,
  ];
  if (branchId) {
    parts.push(Prisma.sql`s."branchId" = ${branchId}`);
  }
  if (range.start) {
    parts.push(Prisma.sql`s."saleDate" >= CAST(${range.start.toISOString()} AS timestamp)`);
  }
  if (range.end) {
    parts.push(Prisma.sql`s."saleDate" <= CAST(${range.end.toISOString()} AS timestamp)`);
  }
  return Prisma.join(parts, " AND ");
}

function saleItemDateWhereSql(
  organizationId: string,
  range: ReportDateRange,
  branchId?: string | null
) {
  const parts: Prisma.Sql[] = [
    Prisma.sql`s."organizationId" = ${organizationId}`,
  ];
  if (branchId) {
    parts.push(Prisma.sql`s."branchId" = ${branchId}`);
  }
  if (range.start) {
    parts.push(Prisma.sql`s."saleDate" >= CAST(${range.start.toISOString()} AS timestamp)`);
  }
  if (range.end) {
    parts.push(Prisma.sql`s."saleDate" <= CAST(${range.end.toISOString()} AS timestamp)`);
  }
  return Prisma.join(parts, " AND ");
}

async function getLiveInstallmentBook(
  organizationId: string,
  range: ReportDateRange,
  branchId?: string | null
) {
  const saleSql = saleDateWhereSql(organizationId, range, branchId);
  const rows = await withDbRetry(() =>
    prisma.$queryRaw<
      Array<{
        installmentCount: number;
        totalInstallmentAmount: number;
        totalInstallmentPaid: number;
      }>
    >`
      SELECT COUNT(*)::int AS "installmentCount",
             COALESCE(SUM(s."totalAmount"), 0)::float AS "totalInstallmentAmount",
             (
               COALESCE(SUM(ip."downPayment"), 0) + COALESCE(SUM(pay.paid), 0)
             )::float AS "totalInstallmentPaid"
      FROM "Sale" s
      INNER JOIN "InstallmentPlan" ip ON ip."saleId" = s.id
      LEFT JOIN (
        SELECT "installmentPlanId", SUM("paidAmount") AS paid
        FROM "InstallmentPayment"
        GROUP BY "installmentPlanId"
      ) pay ON pay."installmentPlanId" = ip.id
      WHERE ${saleSql}
    `
  );

  const row = rows[0];
  const totalInstallmentAmount = Number(row?.totalInstallmentAmount ?? 0);
  const totalInstallmentPaid = Number(row?.totalInstallmentPaid ?? 0);

  return {
    installmentCount: Number(row?.installmentCount ?? 0),
    totalInstallmentAmount,
    totalInstallmentPaid,
    totalInstallmentOutstanding: totalInstallmentAmount - totalInstallmentPaid,
  };
}

export async function getLiveSalesReport(
  organizationId: string,
  range: ReportDateRange,
  branchId?: string | null
) {
  const saleWhere = buildSaleDateFilterFromRange(organizationId, range, branchId);
  const saleSql = saleDateWhereSql(organizationId, range, branchId);
  const itemSql = saleItemDateWhereSql(organizationId, range, branchId);

    const [
    summaryAgg,
    installmentBook,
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
    getLiveInstallmentBook(organizationId, range, branchId),
    withDbRetry(() =>
      prisma.$queryRaw<Array<{ category: string; value: number }>>`
        SELECT COALESCE(c.name, p.category) AS category,
               COALESCE(SUM(
                 si.subtotal * s."totalAmount" / NULLIF(cat.catalog, 0)
               ), 0)::float AS value
        FROM "SaleItem" si
        INNER JOIN "Sale" s ON s.id = si."saleId"
        INNER JOIN "Product" p ON p.id = si."productId"
        LEFT JOIN "Category" c ON c.id = p."categoryId"
        INNER JOIN (
          SELECT "saleId", SUM(subtotal) AS catalog
          FROM "SaleItem"
          GROUP BY "saleId"
        ) cat ON cat."saleId" = s.id
        WHERE ${itemSql}
        GROUP BY COALESCE(c.name, p.category)
        ORDER BY value DESC
      `
    ),
    withDbRetry(() =>
      prisma.$queryRaw<
        Array<{ name: string; quantity: number; revenue: number }>
      >`
        SELECT p.name AS name,
               COALESCE(SUM(si.quantity), 0)::float AS quantity,
               COALESCE(SUM(
                 si.subtotal * s."totalAmount" / NULLIF(cat.catalog, 0)
               ), 0)::float AS revenue
        FROM "SaleItem" si
        INNER JOIN "Sale" s ON s.id = si."saleId"
        INNER JOIN "Product" p ON p.id = si."productId"
        INNER JOIN (
          SELECT "saleId", SUM(subtotal) AS catalog
          FROM "SaleItem"
          GROUP BY "saleId"
        ) cat ON cat."saleId" = s.id
        WHERE ${itemSql}
        GROUP BY p.id, p.name
        ORDER BY revenue DESC
        LIMIT 10
      `
    ),
    withDbRetry(() =>
      prisma.$queryRaw<Array<{ date: string; revenue: number }>>`
        SELECT to_char(s."saleDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
               COALESCE(SUM(s."totalAmount"), 0)::float AS revenue
        FROM "Sale" s
        WHERE ${saleSql}
        GROUP BY to_char(s."saleDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD')
        ORDER BY date ASC
      `
    ),
    withDbRetry(() =>
      prisma.$queryRaw<Array<{ method: string; value: number }>>`
        SELECT COALESCE(s."paymentMethod", 'cash') AS method,
               COALESCE(SUM(s."totalAmount"), 0)::float AS value
        FROM "Sale" s
        WHERE ${saleSql}
        GROUP BY COALESCE(s."paymentMethod", 'cash')
      `
    ),
  ]);

  const totalRevenue = summaryAgg._sum.totalAmount ?? 0;
  const totalOrders = summaryAgg._count._all;
  const installmentRevenue = installmentBook.totalInstallmentAmount;
  const installmentOrders = installmentBook.installmentCount;
  const summary: SalesSnapshotSummary = {
    totalRevenue,
    totalOrders,
    averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0,
    fullPaymentRevenue: totalRevenue - installmentRevenue,
    installmentRevenue,
    fullPaymentOrders: totalOrders - installmentOrders,
    installmentOrders,
    installmentCollected: installmentBook.totalInstallmentPaid,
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
  includeCost: boolean,
  includeExpenses = false,
  branchId?: string | null
): Promise<{
  summary: FinancialSnapshotSummary;
  monthlyBreakdown: Array<{
    month: string;
    revenue: number;
    cost: number | null;
    profit: number | null;
    margin: number | null;
    expenses: number | null;
    netProfit: number | null;
    netMargin: number | null;
  }>;
}> {
  const saleWhere = buildSaleDateFilterFromRange(organizationId, range, branchId);
  const saleSql = saleDateWhereSql(organizationId, range, branchId);
  const showOperatingExpenses = includeCost && includeExpenses;

  const [saleAgg, costRow, installmentBook, monthlyRows, totalExpenses, monthlyExpenses] =
    await Promise.all([
      prisma.sale.aggregate({
        where: saleWhere,
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
      includeCost
        ? withDbRetry(() =>
            prisma.$queryRaw<Array<{ cost: number }>>`
              SELECT COALESCE(SUM(COALESCE(si."lineCOGS", 0)), 0)::float AS cost
              FROM "SaleItem" si
              INNER JOIN "Sale" s ON s.id = si."saleId"
              WHERE ${saleSql}
            `
          )
        : Promise.resolve([{ cost: 0 }]),
      getLiveInstallmentBook(organizationId, range, branchId),
      withDbRetry(() =>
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
        `
      ),
      showOperatingExpenses
        ? getPeriodExpenseTotal(organizationId, range, branchId)
        : Promise.resolve(0),
      showOperatingExpenses
        ? getMonthlyExpenseTotals(organizationId, range, branchId)
        : Promise.resolve([] as Array<{ month: string; expenses: number }>),
    ]);

  const totalRevenue = saleAgg._sum.totalAmount ?? 0;
  const totalOrders = saleAgg._count._all;
  const totalCost = includeCost ? Number(costRow[0]?.cost ?? 0) : null;
  const grossProfit =
    includeCost && totalCost != null ? totalRevenue - totalCost : null;
  const profitMargin =
    includeCost && grossProfit != null
      ? totalRevenue > 0
        ? Math.round((grossProfit / totalRevenue) * 10000) / 100
        : 0
      : null;

  let summary: FinancialSnapshotSummary = {
    totalRevenue,
    totalCost,
    grossProfit,
    profitMargin,
    totalOrders,
    fullPaymentRevenue:
      totalRevenue - installmentBook.totalInstallmentAmount,
    fullPaymentOrders: totalOrders - installmentBook.installmentCount,
    installmentStats: installmentBook,
  };

  if (showOperatingExpenses) {
    summary = withOperatingExpenseMetrics(summary, totalExpenses);
  }

  const months = new Set<string>();
  for (const row of monthlyRows) months.add(row.month);
  for (const row of monthlyExpenses) months.add(row.month);
  const expenseByMonth = new Map(
    monthlyExpenses.map((row) => [row.month, row.expenses])
  );
  const salesByMonth = new Map(
    monthlyRows.map((row) => [
      row.month,
      { revenue: Number(row.revenue), cost: Number(row.cost) },
    ])
  );

  return {
    summary,
    monthlyBreakdown: Array.from(months)
      .sort()
      .map((month) => {
        const salesRow = salesByMonth.get(month);
        const revenue = salesRow?.revenue ?? 0;
        const cost = salesRow?.cost ?? 0;
        const profit = includeCost ? revenue - cost : 0;
        const expenses = showOperatingExpenses
          ? expenseByMonth.get(month) ?? 0
          : 0;
        const netProfit = showOperatingExpenses
          ? roundMoney(profit - expenses)
          : null;
        return {
          month,
          revenue,
          cost: includeCost ? cost : null,
          profit: includeCost ? profit : null,
          margin:
            includeCost
              ? revenue > 0
                ? Math.round((profit / revenue) * 10000) / 100
                : 0
              : null,
          expenses: showOperatingExpenses ? expenses : null,
          netProfit,
          netMargin:
            showOperatingExpenses && netProfit != null
              ? revenue > 0
                ? Math.round((netProfit / revenue) * 10000) / 100
                : 0
              : null,
        };
      }),
  };
}

export async function getLiveInventoryReport(
  organizationId: string,
  range: ReportDateRange,
  canViewProductCost: boolean,
  branchId?: string | null
) {
  const itemSql = saleItemDateWhereSql(organizationId, range, branchId);
  const branchJoin = branchId
    ? Prisma.sql`INNER JOIN "BranchProduct" bp ON bp."productId" = p.id AND bp."branchId" = ${branchId} AND bp."isVisible" = true`
    : consolidatedBranchProductJoinSql(organizationId);
  const stockCol = Prisma.sql`bp.stock`;
  const minStockCol = Prisma.sql`bp."minStock"`;
  const priceCol = branchProductPriceSelectSql(!branchId);

  const [
    summaryRows,
    categoryRows,
    lowStockRows,
    categoryBrandCounts,
    mostSoldRows,
    costProducts,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        totalProducts: number;
        totalStockOnHand: number;
        totalStockValue: number;
        inStockCount: number;
        lowStockCount: number;
        outOfStockCount: number;
      }>
    >`
      SELECT COUNT(*)::int AS "totalProducts",
             COALESCE(SUM(GREATEST(${stockCol}, 0)), 0)::float AS "totalStockOnHand",
             COALESCE(SUM(${priceCol} * ${stockCol}), 0)::float AS "totalStockValue",
             COUNT(*) FILTER (WHERE ${stockCol} > ${minStockCol})::int AS "inStockCount",
             COUNT(*) FILTER (WHERE ${stockCol} > 0 AND ${stockCol} <= ${minStockCol})::int AS "lowStockCount",
             COUNT(*) FILTER (WHERE ${stockCol} = 0)::int AS "outOfStockCount"
      FROM "Product" p
      ${branchJoin}
      WHERE p."organizationId" = ${organizationId}
    `,
    prisma.$queryRaw<Array<{ category: string; count: number; value: number }>>`
      SELECT COALESCE(c.name, p.category) AS category,
             COUNT(*)::int AS count,
             COALESCE(SUM(${priceCol} * ${stockCol}), 0)::float AS value
      FROM "Product" p
      ${branchJoin}
      LEFT JOIN "Category" c ON c.id = p."categoryId"
      WHERE p."organizationId" = ${organizationId}
      GROUP BY COALESCE(c.name, p.category)
    `,
    prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        stock: number;
        minStock: number;
        category: string;
      }>
    >`
      SELECT p.id,
             p.name,
             ${stockCol}::float AS stock,
             ${minStockCol}::float AS "minStock",
             COALESCE(c.name, p.category) AS category
      FROM "Product" p
      ${branchJoin}
      LEFT JOIN "Category" c ON c.id = p."categoryId"
      WHERE p."organizationId" = ${organizationId}
        AND ${stockCol} > 0
        AND ${stockCol} <= ${minStockCol}
      ORDER BY ${stockCol} ASC, p.name ASC
    `,
    prisma.$queryRaw<
      Array<{ totalCategories: number; totalBrands: number }>
    >`
      SELECT COUNT(DISTINCT COALESCE(c.id::text, p.category))::int AS "totalCategories",
             COUNT(DISTINCT p."brandId")::int AS "totalBrands"
      FROM "Product" p
      ${branchJoin}
      LEFT JOIN "Category" c ON c.id = p."categoryId"
      WHERE p."organizationId" = ${organizationId}
    `,
    prisma.$queryRaw<
      Array<{ name: string; quantity: number; revenue: number }>
    >`
        SELECT p.name AS name,
               COALESCE(SUM(si.quantity), 0)::float AS quantity,
               COALESCE(SUM(
                 si.subtotal * s."totalAmount" / NULLIF(cat.catalog, 0)
               ), 0)::float AS revenue
        FROM "SaleItem" si
        INNER JOIN "Sale" s ON s.id = si."saleId"
        INNER JOIN "Product" p ON p.id = si."productId"
        INNER JOIN (
          SELECT "saleId", SUM(subtotal) AS catalog
          FROM "SaleItem"
          GROUP BY "saleId"
        ) cat ON cat."saleId" = s.id
        WHERE ${itemSql}
      GROUP BY p.id, p.name
      ORDER BY quantity DESC
      LIMIT 10
    `,
    canViewProductCost
      ? branchId
        ? prisma.branchProduct
            .findMany({
              where: {
                branchId,
                product: { organizationId },
                isVisible: true,
              },
              select: {
                stock: true,
                product: { select: { cost: true, variations: true } },
              },
            })
            .then((rows) =>
              rows.map((r) => ({
                stock: r.stock,
                cost: r.product.cost,
                variations: r.product.variations,
              }))
            )
        : prisma.branchProduct.findMany({
            where: {
              isVisible: true,
              branch: { organizationId, isActive: true },
              product: { organizationId },
            },
            select: {
              stock: true,
              product: { select: { cost: true, variations: true } },
            },
          })
            .then((rows) =>
              rows.map((row) => ({
                stock: row.stock,
                cost: row.product.cost,
                variations: row.product.variations,
              }))
            )
      : Promise.resolve([]),
  ]);

  const summaryRow = summaryRows[0];
  const totalStockValue = Number(summaryRow?.totalStockValue ?? 0);
  const totalStockCost = canViewProductCost
    ? costProducts.reduce((sum, p) => sum + productStockCostValue(p), 0)
    : null;
  const totalStockProfit =
    canViewProductCost && totalStockCost != null
      ? totalStockValue - totalStockCost
      : null;

  return {
    canViewProductCost,
    summary: {
      totalProducts: Number(summaryRow?.totalProducts ?? 0),
      totalStockOnHand: Number(summaryRow?.totalStockOnHand ?? 0),
      totalStockValue,
      totalStockCost,
      totalStockProfit,
      inStockCount: Number(summaryRow?.inStockCount ?? 0),
      lowStockCount: Number(summaryRow?.lowStockCount ?? 0),
      outOfStockCount: Number(summaryRow?.outOfStockCount ?? 0),
      totalCategories: Number(categoryBrandCounts[0]?.totalCategories ?? 0),
      totalBrands: Number(categoryBrandCounts[0]?.totalBrands ?? 0),
    },
    categoryBreakdown: categoryRows.map((row) => ({
      category: row.category,
      count: Number(row.count),
      value: Number(row.value),
    })),
    lowStockItems: lowStockRows.map((row) => ({
      id: row.id,
      name: row.name,
      stock: Number(row.stock),
      minStock: Number(row.minStock),
      category: row.category,
    })),
    mostSoldProducts: mostSoldRows.map((row) => ({
      name: row.name,
      quantity: Number(row.quantity),
      revenue: Number(row.revenue),
    })),
  };
}

export async function getTodayCategorySales(
  organizationId: string,
  branchId?: string | null
) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const rows = await withDbRetry(() =>
    prisma.$queryRaw<
      Array<{ category: string; value: number }>
    >`
      SELECT COALESCE(c.name, p.category) AS category,
             COALESCE(SUM(
               si.subtotal * s."totalAmount" / NULLIF(cat.catalog, 0)
             ), 0)::float AS value
      FROM "SaleItem" si
      INNER JOIN "Sale" s ON s.id = si."saleId"
      INNER JOIN "Product" p ON p.id = si."productId"
      LEFT JOIN "Category" c ON c.id = p."categoryId"
      INNER JOIN (
        SELECT "saleId", SUM(subtotal) AS catalog
        FROM "SaleItem"
        GROUP BY "saleId"
      ) cat ON cat."saleId" = s.id
      WHERE s."organizationId" = ${organizationId}
        AND s.status IN ('completed', 'installment')
        AND s."saleDate" >= CAST(${todayStart.toISOString()} AS timestamp)
        AND s."saleDate" <= CAST(${todayEnd.toISOString()} AS timestamp)
        ${saleBranchSql(branchId)}
      GROUP BY COALESCE(c.name, p.category)
    `
  );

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
  dayEnd: Date,
  branchId?: string | null
): Promise<number> {
  const result = await withDbRetry(() =>
    prisma.$queryRaw<Array<{ profit: number }>>`
      SELECT COALESCE(SUM(s."totalAmount" - COALESCE(cogs.cost, 0)), 0)::float AS profit
      FROM "Sale" s
      LEFT JOIN (
        SELECT si."saleId", SUM(COALESCE(si."lineCOGS", 0)) AS cost
        FROM "SaleItem" si
        GROUP BY si."saleId"
      ) cogs ON cogs."saleId" = s.id
      WHERE s."organizationId" = ${organizationId}
        AND s.status IN ('completed', 'installment')
        AND s."saleDate" >= CAST(${dayStart.toISOString()} AS timestamp)
        AND s."saleDate" <= CAST(${dayEnd.toISOString()} AS timestamp)
        ${saleBranchSql(branchId)}
    `
  );
  return Number(result[0]?.profit ?? 0);
}

/** Cash mix for full-payment sales in the range. Installment downs belong on installment cash. */
export async function getFullPaymentMix(
  organizationId: string,
  range: ReportDateRange,
  branchId?: string | null
) {
  const dateSql =
    range.start && range.end
      ? Prisma.sql`AND s."saleDate" >= CAST(${range.start.toISOString()} AS timestamp) AND s."saleDate" <= CAST(${range.end.toISOString()} AS timestamp)`
      : range.start
        ? Prisma.sql`AND s."saleDate" >= CAST(${range.start.toISOString()} AS timestamp)`
        : range.end
          ? Prisma.sql`AND s."saleDate" <= CAST(${range.end.toISOString()} AS timestamp)`
          : Prisma.empty;

  const rows = await withDbRetry(() =>
    prisma.$queryRaw<Array<{ method: string; amount: number }>>`
      WITH today_sales AS (
        SELECT s.id, s."totalAmount", s."paymentMethod", s.status
        FROM "Sale" s
        WHERE s."organizationId" = ${organizationId}
          AND s.status = 'completed'
          ${dateSql}
          ${saleBranchSql(branchId)}
          AND NOT EXISTS (
            SELECT 1 FROM "InstallmentPlan" ip WHERE ip."saleId" = s.id
          )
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
          AND ts.status = 'completed'
          AND ts."paymentMethod" IS NOT NULL
          AND ts."paymentMethod" <> 'split'
      ) mixed
      GROUP BY method
    `
  );

  return roundPaymentMix(
    rows.map((row) => ({ method: row.method, amount: Number(row.amount) }))
  );
}

export async function getTodayPaymentMix(
  organizationId: string,
  dayStart: Date,
  dayEnd: Date,
  branchId?: string | null
) {
  return getFullPaymentMix(
    organizationId,
    { start: dayStart, end: dayEnd },
    branchId
  );
}

export { roundPaymentMix } from "@/lib/payment-mix";

