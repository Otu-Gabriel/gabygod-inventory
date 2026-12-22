import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { redactSaleForClient } from "@/lib/product-cost-access";
import { parsePageLimit } from "@/lib/api-pagination";
import { resolveBranchScope } from "@/lib/branch";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INSTALLMENTS)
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
    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const searchParams = request.nextUrl.searchParams;
    const { page, limit, skip } = parsePageLimit(searchParams);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";

    const where: Record<string, unknown> = {
      sale: {
        organizationId: orgId,
        ...(reportBranchId ? { branchId: reportBranchId } : {}),
        ...(search && {
          OR: [
            { customerName: { contains: search, mode: "insensitive" as const } },
            { saleNumber: { contains: search, mode: "insensitive" as const } },
            { customerEmail: { contains: search, mode: "insensitive" as const } },
            { customerPhone: { contains: search, mode: "insensitive" as const } },
          ],
        }),
      },
    };

    if (status) {
      where.status = status;
    }

    const [plans, total] = await Promise.all([
      prisma.installmentPlan.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          sale: {
            select: {
              id: true,
              saleNumber: true,
              customerName: true,
              customerEmail: true,
              customerPhone: true,
              totalAmount: true,
              saleDate: true,
              status: true,
              branch: { select: { id: true, name: true } },
            },
          },
          payments: {
            orderBy: { installmentNumber: "asc" },
          },
        },
      }),
      prisma.installmentPlan.count({ where }),
    ]);

    const plansWithStats = plans.map((plan) => {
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
      const nextPayment = plan.payments.find((p) => p.status === "pending");

      return {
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
          nextPaymentDue: nextPayment?.dueDate || null,
        },
      };
    });

    return NextResponse.json({
      plans: plansWithStats,
      branchScope,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching installments:", error);
    return NextResponse.json(
      { error: "Failed to fetch installments" },
      { status: 500 }
    );
  }
}
