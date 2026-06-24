import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (
      !session ||
      !hasPermission(session.user.permissions, Permission.VIEW_INSTALLMENTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [planTotals, installmentPaidAgg, activePlans] = await Promise.all([
      prisma.installmentPlan.aggregate({
        _sum: { totalAmount: true, downPayment: true },
        _count: { _all: true },
      }),
      prisma.installmentPayment.aggregate({
        _sum: { paidAmount: true },
      }),
      prisma.installmentPlan.findMany({
        where: { status: "active" },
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
    console.error("Error fetching installment statistics:", error);
    return NextResponse.json(
      { error: "Failed to fetch installment statistics" },
      { status: 500 }
    );
  }
}
