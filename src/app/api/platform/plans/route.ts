import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/tenant";
import { hasPlatformPermission } from "@/lib/auth";
import { PlanInterval, PlatformPermission } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createPaystackPlan } from "@/lib/paystack";
import { getPlatformSettings } from "@/lib/platform-settings";

export async function GET() {
  try {
    const ctx = await requirePlatformAdmin();
    if (
      !hasPlatformPermission(
        ctx.session.user.platformPermissions,
        PlatformPermission.MANAGE_PLANS
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const plans = await prisma.plan.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { organizations: true } } },
    });
    return NextResponse.json(plans);
  } catch (error) {
    const status = error instanceof Error && "status" in error ? (error as { status: number }).status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requirePlatformAdmin();
    if (
      !hasPlatformPermission(
        ctx.session.user.platformPermissions,
        PlatformPermission.MANAGE_PLANS
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const platform = await getPlatformSettings();
    const {
      name,
      description,
      amount,
      currency = platform.currency,
      interval = "MONTHLY",
      isDefault = false,
      maxUsers,
      maxProducts,
      maxEmployees,
      allowExports = true,
      allowReports = true,
      allowInstallments = true,
      allowAuditLogs = true,
      syncPaystack = true,
    } = body;

    if (!name || amount == null) {
      return NextResponse.json({ error: "Name and amount required" }, { status: 400 });
    }

    let paystackPlanCode: string | undefined;
    if (syncPaystack && process.env.PAYSTACK_SECRET_KEY) {
      try {
        const ps = await createPaystackPlan({
          name,
          amount,
          interval: interval === "YEARLY" ? "annually" : "monthly",
          currency,
        });
        paystackPlanCode = ps.plan_code;
      } catch (e) {
        console.warn("Paystack plan sync failed:", e);
      }
    }

    if (isDefault) {
      await prisma.plan.updateMany({ data: { isDefault: false } });
    }

    const plan = await prisma.plan.create({
      data: {
        name,
        description,
        amount,
        currency,
        interval: interval as PlanInterval,
        paystackPlanCode,
        isDefault,
        maxUsers,
        maxProducts,
        maxEmployees,
        allowExports,
        allowReports,
        allowInstallments,
        allowAuditLogs,
      },
    });

    return NextResponse.json(plan, { status: 201 });
  } catch (error) {
    const status = error instanceof Error && "status" in error ? (error as { status: number }).status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}
