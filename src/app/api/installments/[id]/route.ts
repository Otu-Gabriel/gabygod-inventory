import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { redactSaleForClient } from "@/lib/product-cost-access";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INSTALLMENTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const plan = await prisma.installmentPlan.findFirst({ where: { id: id, sale: { organizationId: orgId } },
      include: {
        sale: {
          include: {
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    sku: true,
                    cost: true,
                    variations: true,
                  },
                },
              },
            },
            user: {
              select: {
                name: true,
              },
            },
          },
        },
        payments: {
          orderBy: { installmentNumber: "asc" },
        },
      },
    });

    if (!plan) {
      return NextResponse.json(
        { error: "Installment plan not found" },
        { status: 404 }
      );
    }

    // Calculate statistics
    const installmentPaid = plan.payments.reduce(
      (sum, payment) => sum + payment.paidAmount,
      0
    );
    const totalPaid = plan.downPayment + installmentPaid;
    const paidInstallments = plan.payments.filter(
      (p) => p.status === "paid"
    ).length;
    const overduePayments = plan.payments.filter(
      (p) => p.status === "overdue"
    ).length;

    return NextResponse.json({
      ...plan,
      sale: redactSaleForClient(
        plan.sale as unknown as Record<string, unknown>,
        canViewCost
      ),
      statistics: {
        totalPaid,
        remainingAmount: plan.totalAmount - totalPaid,
        paidInstallments,
        remainingInstallments: plan.numberOfInstallments - paidInstallments,
        overduePayments,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching installment plan:", error);
    return NextResponse.json(
      { error: "Failed to fetch installment plan" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.MANAGE_INSTALLMENTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const body = await request.json();
    const { status, notes } = body;

    const existing = await prisma.installmentPlan.findFirst({
      where: { id, sale: { organizationId: orgId } },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Installment plan not found" },
        { status: 404 }
      );
    }

    const updatedPlan = await prisma.installmentPlan.update({ where: { id: id },
      data: {
        ...(status && { status }),
        ...(notes !== undefined && { notes }),
      },
      include: {
        sale: true,
        payments: {
          orderBy: { installmentNumber: "asc" },
        },
      },
    });

    return NextResponse.json(updatedPlan);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating installment plan:", error);
    return NextResponse.json(
      { error: "Failed to update installment plan" },
      { status: 500 }
    );
  }
}

