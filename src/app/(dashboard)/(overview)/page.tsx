import { DashboardOverview } from "../components/DashboardOverview";
import {
  SalesOverview,
  SalesByCategory,
  TopProductsToday,
} from "../components/Chart";
import { DashboardPaginatedTables } from "../components/DashboardPaginatedTables";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  dashboardPageSpacingClass,
  dashboardPageTitleClass,
  dashboardPageSubtitleClass,
} from "@/lib/dashboard-card";
import { dashboardSaleWhere } from "@/lib/dashboard-sales-filter";
import { getDefaultTenantRoute } from "@/lib/tenant-navigation";
import {
  getDayGrossProfit,
  getTodayCategorySales,
  getTodayPaymentMix,
} from "@/lib/report-live-queries";
import { getPeriodExpenseMix, getPeriodExpenseTotal } from "@/lib/expenses";
import { getInstallmentCashReceived } from "@/lib/installment-collections";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import { roundMoney } from "@/lib/utils";
import {
  branchScopeToActiveId,
  resolveDashboardReportBranchId,
  resolveServerBranchScope,
} from "@/lib/branch-server";
import { saleBranchSql } from "@/lib/branch-sql";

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
    prisma.sale.aggregate({
      where: dashboardSaleWhere(
        organizationId,
        { gte: todayStart, lte: todayEnd },
        branchId
      ),
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.sale.aggregate({
      where: dashboardSaleWhere(
        organizationId,
        { gte: yesterdayStart, lte: yesterdayEnd },
        branchId
      ),
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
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
  };
}

async function getSalesOverview(
  organizationId: string,
  branchId: string | null
) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const rows = await prisma.$queryRaw<Array<{ hour: number; revenue: number }>>`
    SELECT EXTRACT(HOUR FROM s."saleDate")::int AS hour,
           COALESCE(SUM(s."totalAmount"), 0)::float AS revenue
    FROM "Sale" s
    WHERE s."organizationId" = ${organizationId}
      AND s.status IN ('completed', 'installment')
      AND s."saleDate" >= ${todayStart} AND s."saleDate" <= ${todayEnd}
      ${saleBranchSql(branchId)}
    GROUP BY EXTRACT(HOUR FROM s."saleDate")
    ORDER BY hour ASC
  `;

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

async function getCategorySales(
  organizationId: string,
  branchId: string | null
) {
  return getTodayCategorySales(organizationId, branchId);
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

  const grouped = await prisma.saleItem.groupBy({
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
  });

  if (grouped.length === 0) {
    return [] as Array<{ name: string; quantity: number }>;
  }

  const products = await prisma.product.findMany({
    where: {
      id: { in: grouped.map((g) => g.productId) },
      organizationId,
    },
    select: { id: true, name: true },
  });
  const nameById = new Map(products.map((p) => [p.id, p.name]));

  return grouped.map((g) => ({
    name: nameById.get(g.productId) ?? "Unknown",
    quantity: g._sum.quantity ?? 0,
  }));
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session || !session.user.organizationId) {
    redirect("/login");
  }

  if (!hasPermission(session.user.permissions, Permission.VIEW_DASHBOARD)) {
    redirect(getDefaultTenantRoute(session.user.permissions));
  }

  const organizationId = session.user.organizationId;
  const branchScope = await resolveServerBranchScope(session);
  const branchId = await resolveDashboardReportBranchId(session);

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const yesterdayEnd = new Date(todayEnd);
  yesterdayEnd.setDate(yesterdayEnd.getDate() - 1);

  const canSeeProfit = hasPermission(
    session.user.permissions,
    Permission.VIEW_PRODUCT_COST,
  );

  const canSeeExpenses = hasPermission(
    session.user.permissions,
    Permission.VIEW_EXPENSES,
  );

  const canSeeNet = canSeeProfit && canSeeExpenses;

  const canSeeInstallmentCash = hasPermission(
    session.user.permissions,
    Permission.VIEW_INSTALLMENTS,
  );

  const profitPromise = canSeeProfit
    ? Promise.all([
        getDayGrossProfit(organizationId, todayStart, todayEnd, branchId),
        getDayGrossProfit(
          organizationId,
          yesterdayStart,
          yesterdayEnd,
          branchId
        ),
      ]).then(([todayProfit, yesterdayProfit]) => {
        return {
          todayProfit,
          yesterdayProfit,
          profitChange: percentChange(todayProfit, yesterdayProfit),
        };
      })
    : Promise.resolve(undefined);

  const expensesPromise = canSeeNet
    ? Promise.all([
        getPeriodExpenseTotal(
          organizationId,
          { start: todayStart, end: todayEnd },
          branchId
        ),
        getPeriodExpenseTotal(
          organizationId,
          { start: yesterdayStart, end: yesterdayEnd },
          branchId
        ),
      ]).then(([todayTotal, yesterdayTotal]) => ({
        todayTotal,
        yesterdayTotal,
        change: percentChange(todayTotal, yesterdayTotal),
      }))
    : Promise.resolve(undefined);

  const expenseMixPromise = canSeeExpenses
    ? getPeriodExpenseMix(
        organizationId,
        { start: todayStart, end: todayEnd },
        branchId
      )
    : Promise.resolve(undefined);

  const [
    stats,
    salesOverview,
    categorySales,
    topProductsToday,
    adminProfit,
    expenseDay,
    salesMix,
    installmentCash,
    expenseMix,
  ] = await Promise.all([
    getDashboardStats(organizationId, branchId),
    getSalesOverview(organizationId, branchId),
    getCategorySales(organizationId, branchId),
    getTopProductsSoldToday(organizationId, branchId),
    profitPromise,
    expensesPromise,
    getTodayPaymentMix(organizationId, todayStart, todayEnd, branchId),
    canSeeInstallmentCash
      ? getInstallmentCashReceived(
          organizationId,
          todayStart,
          todayEnd,
          branchId
        )
      : Promise.resolve(null),
    expenseMixPromise,
  ]);

  const todayNet =
    adminProfit && expenseDay
      ? {
          total: roundMoney(adminProfit.todayProfit - expenseDay.todayTotal),
          change: percentChange(
            adminProfit.todayProfit - expenseDay.todayTotal,
            adminProfit.yesterdayProfit - expenseDay.yesterdayTotal,
          ),
        }
      : undefined;

  return (
    <div className={dashboardPageSpacingClass}>
      <div>
        <h1 className={dashboardPageTitleClass}>Dashboard - Today</h1>
        <p className={dashboardPageSubtitleClass}>
          Overview of today&apos;s sales and performance
        </p>
      </div>

      <DashboardOverview
        stats={stats}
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

      <div className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-3">
        <SalesOverview data={salesOverview} />
        <SalesByCategory data={categorySales} />
        <TopProductsToday data={topProductsToday} />
      </div>

      <DashboardPaginatedTables
        branchScope={branchScope}
        initialActiveBranchId={branchScopeToActiveId(branchScope)}
      />
    </div>
  );
}
