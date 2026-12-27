import { DashboardOverview } from "./DashboardOverview";
import {
  SalesOverview,
  SalesByCategory,
  TopProductsToday,
} from "./Chart";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { dashboardSaleWhere } from "@/lib/dashboard-sales-filter";
import {
  getDayGrossProfit,
  getTodayCategorySales,
  getTodayPaymentMix,
} from "@/lib/report-live-queries";
import { getPeriodExpenseMix, getPeriodExpenseTotal } from "@/lib/expenses";
import { getInstallmentCashReceived } from "@/lib/installment-collections";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import { roundMoney } from "@/lib/utils";
import { unstable_cache } from "next/cache";
import { saleBranchSql } from "@/lib/branch-sql";
import { withDbRetry } from "@/lib/db-retry";

function percentChange(today: number, yesterday: number) {
  if (yesterday > 0) {
    return Math.round(((today - yesterday) / yesterday) * 100);
  }
  return today > 0 ? 100 : 0;
}

async function getDashboardStats(
  organizationId: string,
  branchId: string | null
) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const yesterdayEnd = new Date(todayEnd);
  yesterdayEnd.setDate(yesterdayEnd.getDate() - 1);

  const [todayAgg, yesterdayAgg] = await Promise.all([
    withDbRetry(() =>
      prisma.sale.aggregate({
        where: dashboardSaleWhere(
          organizationId,
          { gte: todayStart, lte: todayEnd },
          branchId
        ),
        _sum: { totalAmount: true },
        _count: { _all: true },
      })
    ),
    withDbRetry(() =>
      prisma.sale.aggregate({
        where: dashboardSaleWhere(
          organizationId,
          { gte: yesterdayStart, lte: yesterdayEnd },
          branchId
        ),
        _sum: { totalAmount: true },
        _count: { _all: true },
      })
    ),
  ]);

  const todayRevenue = todayAgg._sum.totalAmount ?? 0;
  const yesterdayRevenue = yesterdayAgg._sum.totalAmount ?? 0;
  const todayOrders = todayAgg._count._all;
  const yesterdayOrders = yesterdayAgg._count._all;

  const todayAvgPrice = todayOrders > 0 ? todayRevenue / todayOrders : 0;
  const yesterdayAvgPrice =
    yesterdayOrders > 0 ? yesterdayRevenue / yesterdayOrders : 0;

  const revenueChange =
    yesterdayRevenue > 0
      ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100)
      : todayRevenue > 0
        ? 100
        : 0;

  const ordersChange =
    yesterdayOrders > 0
      ? Math.round(((todayOrders - yesterdayOrders) / yesterdayOrders) * 100)
      : todayOrders > 0
        ? 100
        : 0;

  const avgPriceChange =
    yesterdayAvgPrice > 0
      ? Math.round(
          ((todayAvgPrice - yesterdayAvgPrice) / yesterdayAvgPrice) * 100,
        )
      : todayAvgPrice > 0
        ? 100
        : 0;

  return {
    totalRevenue: todayRevenue,
    totalOrders: todayOrders,
    averagePrice: todayAvgPrice,
    revenueChange,
    ordersChange,
    averagePriceChange: avgPriceChange,
    todayStart: todayStart.toISOString(),
    todayEnd: todayEnd.toISOString(),
    yesterdayStart: yesterdayStart.toISOString(),
    yesterdayEnd: yesterdayEnd.toISOString(),
  };
}

export async function DashboardKpiSection({
  organizationId,
  branchId,
  permissions,
}: {
  organizationId: string;
  branchId: string | null;
  permissions: Permission[];
}) {
  const canSeeProfit = hasPermission(permissions, Permission.VIEW_PRODUCT_COST);
  const canSeeExpenses = hasPermission(permissions, Permission.VIEW_EXPENSES);
  const canSeeNet = canSeeProfit && canSeeExpenses;
  const canSeeInstallmentCash = hasPermission(
    permissions,
    Permission.VIEW_INSTALLMENTS
  );

  const stats = await cachedGetDashboardStats(organizationId, branchId);
  const {
    todayStart: todayStartIso,
    todayEnd: todayEndIso,
    yesterdayStart: yesterdayStartIso,
    yesterdayEnd: yesterdayEndIso,
    ...overviewStats
  } = stats;

  const [adminProfit, expenseDay, salesMix, installmentCash, expenseMix] =
    await Promise.all([
      canSeeProfit
        ? Promise.all([
            cachedGetDayGrossProfit(
              organizationId,
              todayStartIso,
              todayEndIso,
              branchId
            ),
            cachedGetDayGrossProfit(
              organizationId,
              yesterdayStartIso,
              yesterdayEndIso,
              branchId
            ),
          ]).then(([todayProfit, yesterdayProfit]) => ({
            todayProfit,
            yesterdayProfit,
            profitChange: percentChange(todayProfit, yesterdayProfit),
          }))
        : Promise.resolve(undefined),
      canSeeNet
        ? Promise.all([
            cachedGetPeriodExpenseTotal(
              organizationId,
              todayStartIso,
              todayEndIso,
              branchId
            ),
            cachedGetPeriodExpenseTotal(
              organizationId,
              yesterdayStartIso,
              yesterdayEndIso,
              branchId
            ),
          ]).then(([todayTotal, yesterdayTotal]) => ({
            todayTotal,
            yesterdayTotal,
            change: percentChange(todayTotal, yesterdayTotal),
          }))
        : Promise.resolve(undefined),
      cachedGetTodayPaymentMix(
        organizationId,
        todayStartIso,
        todayEndIso,
        branchId
      ),
      canSeeInstallmentCash
        ? cachedGetInstallmentCashReceived(
            organizationId,
            todayStartIso,
            todayEndIso,
            branchId
          )
        : Promise.resolve(null),
      canSeeExpenses
        ? cachedGetPeriodExpenseMix(
            organizationId,
            todayStartIso,
            todayEndIso,
            branchId
          )
        : Promise.resolve(undefined),
    ]);

  const todayNet =
    adminProfit && expenseDay
      ? {
          total: roundMoney(adminProfit.todayProfit - expenseDay.todayTotal),
          change: percentChange(
            adminProfit.todayProfit - expenseDay.todayTotal,
            adminProfit.yesterdayProfit - expenseDay.yesterdayTotal
          ),
        }
      : undefined;

  return (
    <DashboardOverview
      stats={overviewStats}
      adminProfit={adminProfit}
      todayExpenses={
        expenseDay
          ? { total: expenseDay.todayTotal, change: expenseDay.change }
          : undefined
      }
      todayNet={todayNet}
      salesMix={salesMix.map((row) => ({
        method: row.method,
        label: formatPaymentMethodLabel(row.method),
        amount: row.amount,
      }))}
      installmentCash={installmentCash}
      expenseMix={expenseMix}
    />
  );
}

async function getSalesOverview(organizationId: string, branchId: string | null) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const rows = await withDbRetry(() =>
    prisma.$queryRaw<Array<{ hour: number; revenue: number }>>`
      SELECT EXTRACT(HOUR FROM s."saleDate")::int AS hour,
             COALESCE(SUM(s."totalAmount"), 0)::float AS revenue
      FROM "Sale" s
      WHERE s."organizationId" = ${organizationId}
        AND s.status IN ('completed', 'installment')
        AND s."saleDate" >= CAST(${todayStart.toISOString()} AS timestamp) AND s."saleDate" <= CAST(${todayEnd.toISOString()} AS timestamp)
        ${saleBranchSql(branchId)}
      GROUP BY EXTRACT(HOUR FROM s."saleDate")
      ORDER BY hour ASC
    `
  );

  const byHour = new Map<number, number>();
  for (const r of rows) {
    byHour.set(r.hour, Number(r.revenue));
  }

  const data: Array<{ hour: string; revenue: number }> = [];
  for (let hour = 0; hour < 24; hour++) {
    data.push({
      hour: hour.toString().padStart(2, "0") + ":00",
      revenue: byHour.get(hour) ?? 0,
    });
  }
  return data;
}

async function getTopProductsSoldToday(
  organizationId: string,
  branchId: string | null
) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const grouped = await withDbRetry(() =>
    prisma.saleItem.groupBy({
      by: ["productId"],
      where: {
        sale: dashboardSaleWhere(
          organizationId,
          { gte: todayStart, lte: todayEnd },
          branchId
        ),
      },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 8,
    })
  );

  if (grouped.length === 0) {
    return [] as Array<{ name: string; quantity: number }>;
  }

  const products = await withDbRetry(() =>
    prisma.product.findMany({
      where: {
        id: { in: grouped.map((g) => g.productId) },
        organizationId,
      },
      select: { id: true, name: true },
    })
  );
  const nameById = new Map(products.map((p) => [p.id, p.name]));

  return grouped.map((g) => ({
    name: nameById.get(g.productId) ?? "Unknown",
    quantity: g._sum.quantity ?? 0,
  }));
}

export async function DashboardChartsSection({
  organizationId,
  branchId,
}: {
  organizationId: string;
  branchId: string | null;
}) {
  const [salesOverview, categorySales, topProductsToday] = await Promise.all([
    cachedGetSalesOverview(organizationId, branchId),
    getTodayCategorySales(organizationId, branchId),
    cachedGetTopProductsSoldToday(organizationId, branchId),
  ]);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-3">
      <SalesOverview data={salesOverview} />
      <SalesByCategory data={categorySales} />
      <TopProductsToday data={topProductsToday} />
    </div>
  );
}

const cachedGetDashboardStats = unstable_cache(getDashboardStats, ["dashboard-stats"], {
  revalidate: 30,
});
const cachedGetSalesOverview = unstable_cache(getSalesOverview, ["sales-overview"], {
  revalidate: 35,
});
const cachedGetTopProductsSoldToday = unstable_cache(
  getTopProductsSoldToday,
  ["top-products-today"],
  { revalidate: 40 }
);
const cachedGetDayGrossProfit = unstable_cache(
  (
    organizationId: string,
    dayStartIso: string,
    dayEndIso: string,
    branchId: string | null
  ) =>
    getDayGrossProfit(
      organizationId,
      new Date(dayStartIso),
      new Date(dayEndIso),
      branchId
    ),
  ["day-gross-profit"],
  { revalidate: 45 }
);
const cachedGetPeriodExpenseTotal = unstable_cache(
  (
    organizationId: string,
    startIso: string,
    endIso: string,
    branchId: string | null
  ) =>
    getPeriodExpenseTotal(
      organizationId,
      { start: new Date(startIso), end: new Date(endIso) },
      branchId
    ),
  ["period-expense-total"],
  { revalidate: 50 }
);
const cachedGetTodayPaymentMix = unstable_cache(
  (
    organizationId: string,
    dayStartIso: string,
    dayEndIso: string,
    branchId: string | null
  ) =>
    getTodayPaymentMix(
      organizationId,
      new Date(dayStartIso),
      new Date(dayEndIso),
      branchId
    ),
  ["today-payment-mix"],
  { revalidate: 55 }
);
const cachedGetInstallmentCashReceived = unstable_cache(
  (
    organizationId: string,
    dayStartIso: string,
    dayEndIso: string,
    branchId: string | null
  ) =>
    getInstallmentCashReceived(
      organizationId,
      new Date(dayStartIso),
      new Date(dayEndIso),
      branchId
    ),
  ["installment-cash-received"],
  { revalidate: 60 }
);
const cachedGetPeriodExpenseMix = unstable_cache(
  (
    organizationId: string,
    startIso: string,
    endIso: string,
    branchId: string | null
  ) =>
    getPeriodExpenseMix(
      organizationId,
      { start: new Date(startIso), end: new Date(endIso) },
      branchId
    ),
  ["period-expense-mix"],
  { revalidate: 65 }
);

