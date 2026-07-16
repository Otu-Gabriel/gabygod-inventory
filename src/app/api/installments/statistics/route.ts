import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INSTALLMENTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const saleOrgFilter = { sale: { organizationId: orgId } };

    const [planTotals, installmentPaidAgg, activePlans] = await Promise.all([
      prisma.installmentPlan.aggregate({
        where: saleOrgFilter,
        _sum: { totalAmount: true, downPayment: true },
        _count: { _all: true },
      }),
      prisma.installmentPayment.aggregate({
        where: {
          installmentPlan: { sale: { organizationId: orgId } },
        },
        _sum: { paidAmount: true },
      }),
      prisma.installmentPlan.findMany({
        where: { status: "active", sale: { organizationId: orgId } },
        select: {
          sale: {
            select: {
              customerId: true,
              customerName: true,
            },
          },
        },
      }),
    ]);

    const totalAmountToBePaid = planTotals._sum.totalAmount ?? 0;
    const downPaymentTotal = planTotals._sum.downPayment ?? 0;
    const installmentPaidTotal = installmentPaidAgg._sum.paidAmount ?? 0;
    const amountPaid = downPaymentTotal + installmentPaidTotal;
    const amountReceivable = totalAmountToBePaid - amountPaid;

    const uniqueCustomers = new Set(
      activePlans.map(
        (plan) => plan.sale.customerId ?? plan.sale.customerName
      )
    );

    return NextResponse.json({
      customersOnInstallment: uniqueCustomers.size,
      activePlans: activePlans.length,
      totalPlans: planTotals._count._all,
      totalAmountToBePaid,
      amountPaid,
      amountReceivable,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching installment statistics:", error);
    return NextResponse.json(
      { error: "Failed to fetch installment statistics" },
      { status: 500 }
    );
  }
}
