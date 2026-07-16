import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_CUSTOMERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const totalCustomers = await prisma.customer.count({
      where: { organizationId: orgId },
    });

    const activeCustomers = await prisma.customer.count({
      where: { organizationId: orgId, status: "active" },
    });

    const newCustomersThisMonth = await prisma.customer.count({
      where: {
        organizationId: orgId,
        createdAt: {
          gte: startOfMonth,
        },
      },
    });

    const topCustomers = await prisma.customer.findMany({
      where: { organizationId: orgId },
      include: {
        sales: {
          select: {
            totalAmount: true,
          },
        },
      },
      take: 10,
    });

    const customersWithTotal = topCustomers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      totalSpent: customer.sales.reduce(
        (sum, sale) => sum + sale.totalAmount,
        0
      ),
      totalSales: customer.sales.length,
    }));

    customersWithTotal.sort((a, b) => b.totalSpent - a.totalSpent);

    // Get customers with pending payments
    const customersWithPendingPayments = await prisma.customer.findMany({
      where: { organizationId: orgId },
      include: {
        sales: {
          include: {
            installmentPlan: {
              include: {
                payments: true,
              },
            },
          },
        },
      },
    });

    const customersWithPayments = customersWithPendingPayments
      .map((customer) => {
        const pendingAmount = customer.sales
          .flatMap((sale) => sale.installmentPlan?.payments || [])
          .filter(
            (payment) =>
              payment.status === "pending" || payment.status === "overdue"
          )
          .reduce(
            (sum, payment) => sum + (payment.amount - payment.paidAmount),
            0
          );

        return {
          id: customer.id,
          name: customer.name,
          pendingAmount,
        };
      })
      .filter((c) => c.pendingAmount > 0)
      .sort((a, b) => b.pendingAmount - a.pendingAmount)
      .slice(0, 10);

    return NextResponse.json({
      totalCustomers,
      activeCustomers,
      newCustomersThisMonth,
      topCustomers: customersWithTotal.slice(0, 5),
      customersWithPendingPayments: customersWithPayments.length,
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








