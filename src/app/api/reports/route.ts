import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { canViewEmployeeCompensation, hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import { parseReportDateRange } from "@/lib/report-snapshot";
import {
  getLiveFinancialReport,
  getLiveInventoryReport,
  getLiveSalesReport,
} from "@/lib/report-live-queries";
import { getDrawerCashSummary } from "@/lib/cash-drawer";
import { parsePageLimit } from "@/lib/api-pagination";
import { resolveBranchScope } from "@/lib/branch";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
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
    const canViewInstallments = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_INSTALLMENTS
    );
    const canViewExpenses = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_EXPENSES
    );

    const { searchParams } = new URL(request.url);
    const branchScope = await resolveBranchScope({
      organizationId: orgId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
      allowConsolidated: true,
    });
    const reportBranchId =
      branchScope.mode === "branch" ? branchScope.branchId : null;

    const { page, limit, skip } = parsePageLimit(searchParams);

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
        const [report, drawerCash] = await Promise.all([
          getLiveSalesReport(orgId, range, reportBranchId),
          getDrawerCashSummary(
            orgId,
            range,
            canViewInstallments,
            false,
            reportBranchId
          ),
        ]);
        return NextResponse.json({
          type: "sales",
          ...report,
          drawerCash,
          branchScope,
        });
      }

      case "inventory": {
        const report = await getLiveInventoryReport(
          orgId,
          range,
          canViewProductCost,
          reportBranchId
        );
        return NextResponse.json({
          type: "inventory",
          ...report,
          branchScope,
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
            ...(reportBranchId ? { branchId: reportBranchId } : {}),
            ...(dateFilter && { saleDate: dateFilter }),
          },
          _count: {
            id: true,
          },
          _sum: {
            totalAmount: true,
          },
        });

        const userIds = salesByEmployee.map((sale) => sale.userId);
        const users = userIds.length
          ? await prisma.user.findMany({
              where: { organizationId: orgId, id: { in: userIds } },
              select: { id: true, name: true, email: true },
            })
          : [];
        const userById = new Map(users.map((user) => [user.id, user]));

        const employeeSales = salesByEmployee.map((sale) => {
          const user = userById.get(sale.userId);
          return {
            userId: sale.userId,
            name: user?.name || "Unknown",
            email: user?.email || "",
            salesCount: sale._count.id,
            totalRevenue: sale._sum.totalAmount || 0,
          };
        });

        // Find employee with highest sales
        const topSalesEmployee = employeeSales.length > 0
          ? employeeSales.sort((a, b) => b.totalRevenue - a.totalRevenue)[0]
          : null;

        const canViewSalary = canViewEmployeeCompensation(
          ctx.session.user.permissions,
          ctx.userRole
        );

        const mappedEmployees = employees.map((e) => {
          return {
            id: e.id,
            name: e.name || "",
            email: e.email || "",
            phone: e.phone || null,
            position: e.position || "",
            department: e.department || null,
            salary: canViewSalary ? e.salary || null : null,
            status: e.status || "active",
            hireDate: e.hireDate,
            address: e.address || null,
            createdAt: e.createdAt,
            updatedAt: e.updatedAt,
          };
        });

        const totalEmployeesCount = mappedEmployees.length;
        const totalPages = Math.max(1, Math.ceil(totalEmployeesCount / limit));
        const safePage = Math.min(Math.max(1, page), totalPages);
        const safeSkip = (safePage - 1) * limit;
        const pagedEmployees = mappedEmployees.slice(safeSkip, safeSkip + limit);

        const responseData = {
          type: "employees",
          branchScope,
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
          employees: pagedEmployees,
          pagination: {
            page: safePage,
            limit,
            total: totalEmployeesCount,
            totalPages,
          },
        };
        
        return NextResponse.json(responseData);
      }

      case "financial": {
        const [report, drawerCash] = await Promise.all([
          getLiveFinancialReport(
            orgId,
            range,
            canViewProductCost,
            canViewExpenses,
            reportBranchId
          ),
          getDrawerCashSummary(
            orgId,
            range,
            canViewInstallments,
            canViewExpenses,
            reportBranchId
          ),
        ]);

        return NextResponse.json({
          type: "financial",
          canViewProductCost,
          canViewExpenses: canViewProductCost && canViewExpenses,
          summary: report.summary,
          monthlyBreakdown: report.monthlyBreakdown,
          drawerCash,
          branchScope,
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

