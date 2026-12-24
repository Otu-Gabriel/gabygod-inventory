import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { resolveBranchScope } from "@/lib/branch";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_CUSTOMERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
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

    const saleScope = {
      organizationId: orgId,
      ...(reportBranchId ? { branchId: reportBranchId } : {}),
    };

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const customerBranchFilter = reportBranchId
      ? { sales: { some: { branchId: reportBranchId } } }
      : {};

    const [
      totalCustomers,
      activeCustomers,
      newCustomersThisMonth,
      topSpend,
      pendingCustomerSales,
    ] = await Promise.all([
      prisma.customer.count({
        where: { organizationId: orgId, ...customerBranchFilter },
      }),
      prisma.customer.count({
        where: { organizationId: orgId, status: "active", ...customerBranchFilter },
      }),
      prisma.customer.count({
        where: {
          organizationId: orgId,
          createdAt: { gte: startOfMonth },
          ...customerBranchFilter,
        },
      }),
      prisma.sale.groupBy({
        by: ["customerId"],
        where: {
          ...saleScope,
          customerId: { not: null },
        },
        _sum: { totalAmount: true },
        _count: { id: true },
        orderBy: { _sum: { totalAmount: "desc" } },
        take: 5,
      }),
      prisma.sale.findMany({
        where: {
          ...saleScope,
          customerId: { not: null },
          installmentPlan: {
            payments: {
              some: { status: { in: ["pending", "overdue"] } },
            },
          },
        },
        select: { customerId: true },
        distinct: ["customerId"],
      }),
    ]);

    const topIds = topSpend
      .map((row) => row.customerId)
      .filter((id): id is string => Boolean(id));
    const topPeople =
      topIds.length === 0
        ? []
        : await prisma.customer.findMany({
            where: { organizationId: orgId, id: { in: topIds } },
            select: { id: true, name: true },
          });
    const nameById = new Map(topPeople.map((c) => [c.id, c.name]));

    const topCustomers = topSpend
      .filter((row) => row.customerId)
      .map((row) => ({
        id: row.customerId as string,
        name: nameById.get(row.customerId as string) ?? "Customer",
        totalSpent: row._sum.totalAmount ?? 0,
        totalSales: row._count.id,
      }));

    return NextResponse.json({
      totalCustomers,
      activeCustomers,
      newCustomersThisMonth,
      topCustomers,
      customersWithPendingPayments: pendingCustomerSales.length,
      branchScope,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching customer statistics:", error);
    return NextResponse.json(
      { error: "Failed to fetch customer statistics" },
      { status: 500 }
    );
  }
}