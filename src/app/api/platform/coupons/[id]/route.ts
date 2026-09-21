import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requirePlatformAdmin } from "@/lib/tenant";
import { hasPlatformPermission } from "@/lib/auth";
import { PlatformPermission } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

async function requireCouponsPermission() {
  const ctx = await requirePlatformAdmin();
  if (
    !hasPlatformPermission(
      ctx.session.user.platformPermissions,
      PlatformPermission.MANAGE_COUPONS
    )
  ) {
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }
  return ctx;
}

function errorResponse(error: unknown) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return NextResponse.json(
      { error: "A coupon with this code already exists." },
      { status: 409 }
    );
  }
  const status =
    error instanceof Error && "status" in error
      ? (error as { status: number }).status
      : 500;
  return NextResponse.json(
    { error: error instanceof Error ? error.message : "Error" },
    { status }
  );
}

function optionalInt(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function optionalDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    await requireCouponsPermission();
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Coupon not found" }, { status: 404 });
    }

    const code =
      typeof body.code === "string" ? body.code.trim().toUpperCase() : undefined;
    if (code !== undefined && !code) {
      return NextResponse.json({ error: "Coupon code required" }, { status: 400 });
    }

    const discountPercent = optionalInt(body.discountPercent);
    if (
      discountPercent != null &&
      (discountPercent < 0 || discountPercent > 100)
    ) {
      return NextResponse.json(
        { error: "Discount percent must be between 0 and 100." },
        { status: 400 }
      );
    }

    const extraTrialDays = optionalInt(body.extraTrialDays);
    if (extraTrialDays != null && extraTrialDays < 0) {
      return NextResponse.json(
        { error: "Extra trial days cannot be negative." },
        { status: 400 }
      );
    }

    const coupon = await prisma.coupon.update({
      where: { id },
      data: {
        ...(code !== undefined && { code }),
        ...(body.description !== undefined && {
          description:
            typeof body.description === "string" && body.description.trim()
              ? body.description.trim()
              : null,
        }),
        ...(discountPercent !== undefined && { discountPercent }),
        ...(body.discountAmount !== undefined && {
          discountAmount: optionalInt(body.discountAmount),
        }),
        ...(extraTrialDays !== undefined && {
          extraTrialDays: extraTrialDays ?? 0,
        }),
        ...(body.maxUses !== undefined && { maxUses: optionalInt(body.maxUses) }),
        ...(body.expiresAt !== undefined && {
          expiresAt: optionalDate(body.expiresAt),
        }),
        ...(body.isActive !== undefined && { isActive: Boolean(body.isActive) }),
      },
      include: { _count: { select: { organizations: true } } },
    });

    return NextResponse.json(coupon);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await requireCouponsPermission();
    const { id } = await context.params;

    const coupon = await prisma.coupon.findUnique({
      where: { id },
      include: { _count: { select: { organizations: true } } },
    });

    if (!coupon) {
      return NextResponse.json({ error: "Coupon not found" }, { status: 404 });
    }

    await prisma.coupon.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
