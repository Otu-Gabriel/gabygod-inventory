import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import { productStockCostValue } from "@/lib/product-variations";
import { redactSaleForClient } from "@/lib/product-cost-access";
import {
  parseReportDateRange,
  fetchSalesForReport,
  buildSalesSnapshotSummary,
  buildSalesReportBreakdown,
  buildFinancialSnapshotSummary,
  buildFinancialMonthlyBreakdown,
} from "@/lib/report-snapshot";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_REPORTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;


    await requireLimit(orgId, "reports");
    const canViewProductCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const { searchParams } = new URL(request.url);
    const reportType = searchParams.get("type") || "sales";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const range = parseReportDateRange(startDate, endDate);
    const dateFilter =
      range.start || range.end
        ? {
            ...(range.start ? { gte: range.start } : {}),
            ...(range.end ? { lte: range.end } : {}),
          }
        : undefined;

    switch (reportType) {
      case "sales": {
        const sales = await fetchSalesForReport(orgId, range);
        const summary = buildSalesSnapshotSummary(sales);
        const breakdown = buildSalesReportBreakdown(sales);

        return NextResponse.json({
          type: "sales",
          summary,
          ...breakdown,
          sales: sales
            .slice(0, 100)
            .map((s) =>
              redactSaleForClient(
                s as unknown as Record<string, unknown>,
                canViewProductCost
              )
            ),
        });
      }

      case "inventory": {
        const [products, totalCategories, totalBrands] = await Promise.all([
          prisma.product.findMany({
            where: { organizationId: orgId },
            include: {
              brand: {
                select: {
                  name: true,
                  category: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
              categoryRecord: {
                select: { name: true },
              },
              saleItems: {
                where: dateFilter
                  ? {
                      sale: { organizationId: orgId },
                      createdAt: dateFilter,
                    }
                  : { sale: { organizationId: orgId } },
                include: {
                  sale: true,
                },
              },
            },
          }),
          prisma.category.count({ where: { organizationId: orgId } }),
          prisma.brand.count({ where: { organizationId: orgId } }),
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

        // Inventory by category
        const categoryMap = new Map<string, { count: number; value: number }>();
        products.forEach((product) => {
          const category = product.categoryRecord?.name || product.category;
          const existing = categoryMap.get(category) || { count: 0, value: 0 };
          categoryMap.set(category, {
            count: existing.count + 1,
            value: existing.value + product.price * product.stock,
          });
        });

        // Most sold products
        const productSalesMap = new Map<string, { name: string; quantity: number; revenue: number }>();
        products.forEach((product) => {
          const totalQuantity = product.saleItems.reduce((sum, item) => sum + item.quantity, 0);
          const totalRevenue = product.saleItems.reduce((sum, item) => sum + item.subtotal, 0);
          if (totalQuantity > 0) {
            productSalesMap.set(product.id, {
              name: product.name,
              quantity: totalQuantity,
              revenue: totalRevenue,
            });
          }
        });

        const mostSoldProducts = Array.from(productSalesMap.values())
          .sort((a, b) => b.quantity - a.quantity)
          .slice(0, 10);

        return NextResponse.json({
          type: "inventory",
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
          categoryBreakdown: Array.from(categoryMap.entries()).map(([category, data]) => ({
            category,
            ...data,
          })),
          lowStockItems: lowStockItems.map((p) => ({
            id: p.id,
            name: p.name,
            stock: p.stock,
            minStock: p.minStock,
            category: p.categoryRecord?.name || p.category,
          })),
          mostSoldProducts,
        });
      }

      case "employees": {
        // Always fetch ALL employees for accurate stats (not filtered by date)
        // Date filter only affects sales performance data and employee list display
        const allEmployees = await prisma.employee.findMany({
          where: { organizationId: orgId },
          orderBy: {
            hireDate: "desc",
          },
        });

        // Calculate stats from ALL employees (always current/live data)
        const totalEmployees = allEmployees.length;
        // Count active employees - check for various active status values
        const activeEmployees = allEmployees.filter((e) => {
          const status = (e.status || "").toLowerCase().trim();
          return status === "active" || status === "";
        }).length;
        const inactiveEmployees = totalEmployees - activeEmployees;

        // For display, optionally filter by hire date if date range is provided
        // Only filter if BOTH start and end dates are valid
        let employees = allEmployees;
        if (dateFilter && range.start && range.end) {
          employees = allEmployees.filter((e) => {
            const hireDate = new Date(e.hireDate);
            hireDate.setHours(0, 0, 0, 0);
            return hireDate >= range.start! && hireDate <= range.end!;
          });
        }

        // Employees by department - use ALL employees for accurate breakdown
        const departmentMap = new Map<string, number>();
        allEmployees.forEach((employee) => {
          const dept = employee.department || "Unassigned";
          const current = departmentMap.get(dept) || 0;
          departmentMap.set(dept, current + 1);
        });

        // Employees by position - use ALL employees for accurate breakdown
        const positionMap = new Map<string, number>();
        allEmployees.forEach((employee) => {
          const pos = employee.position;
          const current = positionMap.get(pos) || 0;
          positionMap.set(pos, current + 1);
        });

        // Get sales by employee (if user has sales)
        const salesByEmployee = await prisma.sale.groupBy({
          by: ["userId"],
          where: {
            organizationId: orgId,
            ...(dateFilter && { saleDate: dateFilter }),
          },
          _count: {
            id: true,
          },
          _sum: {
            totalAmount: true,
          },
        });

        const employeeSales = await Promise.all(
          salesByEmployee.map(async (sale) => {
            const user = await prisma.user.findFirst({ where: { id: sale.userId, organizationId: orgId },
              select: { name: true, email: true },
            });
            return {
              userId: sale.userId,
              name: user?.name || "Unknown",
              email: user?.email || "",
              salesCount: sale._count.id,
              totalRevenue: sale._sum.totalAmount || 0,
            };
          })
        );

        // Find employee with highest sales
        const topSalesEmployee = employeeSales.length > 0
          ? employeeSales.sort((a, b) => b.totalRevenue - a.totalRevenue)[0]
          : null;

        const mappedEmployees = employees.map((e) => {
          // Ensure all fields are properly mapped
          return {
            id: e.id,
            name: e.name || "",
            email: e.email || "",
            phone: e.phone || null,
            position: e.position || "",
            department: e.department || null,
            salary: e.salary || null,
            status: e.status || "active",
            hireDate: e.hireDate,
            address: e.address || null,
            createdAt: e.createdAt,
            updatedAt: e.updatedAt,
          };
        });

        const responseData = {
          type: "employees",
          summary: {
            totalEmployees,
            activeEmployees,
            inactiveEmployees,
            topSalesEmployee: topSalesEmployee ? {
              name: topSalesEmployee.name,
              email: topSalesEmployee.email,
              salesCount: topSalesEmployee.salesCount,
              totalRevenue: topSalesEmployee.totalRevenue,
            } : null,
          },
          departmentBreakdown: Array.from(departmentMap.entries()).map(([department, count]) => ({
            department,
            count,
          })),
          positionBreakdown: Array.from(positionMap.entries()).map(([position, count]) => ({
            position,
            count,
          })),
          employeeSales: employeeSales.sort((a, b) => b.totalRevenue - a.totalRevenue),
          employees: mappedEmployees,
        };
        
        return NextResponse.json(responseData);
      }

      case "financial": {
        const sales = await fetchSalesForReport(orgId, range);
        const financialSummary = buildFinancialSnapshotSummary(
          sales,
          canViewProductCost
        );
        const monthlyBreakdown = buildFinancialMonthlyBreakdown(
          sales,
          canViewProductCost
        );

        return NextResponse.json({
          type: "financial",
          canViewProductCost,
          summary: financialSummary,
          monthlyBreakdown,
        });
      }

      default:
        return NextResponse.json({ error: "Invalid report type" }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error) {
      const message = error.message;
      if (
        message.includes("not available on your plan") ||
        message.includes("limit reached")
      ) {
        return NextResponse.json({ error: message }, { status: 403 });
      }
    }
    console.error("Error fetching report:", error);
    return NextResponse.json(
      { error: "Failed to fetch report" },
      { status: 500 }
    );
  }
}

