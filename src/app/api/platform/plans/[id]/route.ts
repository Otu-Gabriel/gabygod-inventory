import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/tenant";
import { hasPlatformPermission } from "@/lib/auth";
import { PlanInterval, PlatformPermission } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

async function requirePlansPermission() {
  const ctx = await requirePlatformAdmin();
  if (
    !hasPlatformPermission(
      ctx.session.user.platformPermissions,
      PlatformPermission.MANAGE_PLANS
    )
  ) {
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }
  return ctx;
}

function errorResponse(error: unknown) {
  const status =
    error instanceof Error && "status" in error
      ? (error as { status: number }).status
      : 500;
  return NextResponse.json(
    { error: error instanceof Error ? error.message : "Error" },
    { status }
  );
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await requirePlansPermission();
    const { id } = await context.params;

    const plan = await prisma.plan.findUnique({
      where: { id },
      include: { _count: { select: { organizations: true } } },
    });

    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    return NextResponse.json(plan);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    await requirePlansPermission();
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.plan.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const {
      name,
      description,
      amount,
      currency,
      interval,
      isDefault,
      isActive,
      maxUsers,
      maxProducts,
      maxEmployees,
      allowExports,
      allowReports,
      allowInstallments,
      allowAuditLogs,
    } = body;

    if (isDefault === true) {
      await prisma.plan.updateMany({
        where: { id: { not: id } },
        data: { isDefault: false },
      });
    }

    const plan = await prisma.plan.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(amount !== undefined && { amount: Number(amount) }),
        ...(currency !== undefined && { currency }),
        ...(interval !== undefined && { interval: interval as PlanInterval }),
        ...(isDefault !== undefined && { isDefault: Boolean(isDefault) }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
        ...(maxUsers !== undefined && {
          maxUsers: maxUsers === null ? null : Number(maxUsers),
        }),
        ...(maxProducts !== undefined && {
          maxProducts: maxProducts === null ? null : Number(maxProducts),
        }),
        ...(maxEmployees !== undefined && {
          maxEmployees: maxEmployees === null ? null : Number(maxEmployees),
        }),
        ...(allowExports !== undefined && { allowExports: Boolean(allowExports) }),
        ...(allowReports !== undefined && { allowReports: Boolean(allowReports) }),
        ...(allowInstallments !== undefined && {
          allowInstallments: Boolean(allowInstallments),
        }),
        ...(allowAuditLogs !== undefined && {
          allowAuditLogs: Boolean(allowAuditLogs),
        }),
      },
      include: { _count: { select: { organizations: true } } },
    });

    return NextResponse.json(plan);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await requirePlansPermission();
    const { id } = await context.params;

    const plan = await prisma.plan.findUnique({
      where: { id },
      include: { _count: { select: { organizations: true } } },
    });

    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    if (plan._count.organizations > 0) {
      const deactivated = await prisma.plan.update({
        where: { id },
        data: { isActive: false, isDefault: false },
      });
      return NextResponse.json({
        deactivated: true,
        message:
          "Plan is assigned to tenants and was deactivated instead of deleted.",
        plan: deactivated,
      });
    }

    if (plan.isDefault) {
      const fallback = await prisma.plan.findFirst({
        where: { id: { not: id }, isActive: true },
        orderBy: { createdAt: "asc" },
      });
      if (fallback) {
        await prisma.plan.update({
          where: { id: fallback.id },
          data: { isDefault: true },
        });
      }
    }

    await prisma.plan.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
