import { NextRequest, NextResponse } from "next/server";
import { Prisma, PlatformPermission } from "@prisma/client";
import { requirePlatformAdmin } from "@/lib/tenant";
import { hasPlatformPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const ctx = await requirePlatformAdmin();
    if (
      !hasPlatformPermission(
        ctx.session.user.platformPermissions,
        PlatformPermission.MANAGE_COUPONS
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { organizations: true } } },
    });
    return NextResponse.json(coupons);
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
        PlatformPermission.MANAGE_COUPONS
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const {
      code,
      description,
      discountPercent,
      discountAmount,
      extraTrialDays = 0,
      maxUses,
      expiresAt,
    } = body;

    if (!code || typeof code !== "string" || !code.trim()) {
      return NextResponse.json({ error: "Coupon code required" }, { status: 400 });
    }

    const percent =
      discountPercent === null || discountPercent === undefined || discountPercent === ""
        ? null
        : Number(discountPercent);
    if (percent != null && (Number.isNaN(percent) || percent < 0 || percent > 100)) {
      return NextResponse.json(
        { error: "Discount percent must be between 0 and 100." },
        { status: 400 }
      );
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: code.trim().toUpperCase(),
        description:
          typeof description === "string" && description.trim()
            ? description.trim()
            : null,
        discountPercent: percent,
        discountAmount:
          discountAmount === null || discountAmount === undefined || discountAmount === ""
            ? null
            : Number(discountAmount),
        extraTrialDays: Number(extraTrialDays) || 0,
        maxUses:
          maxUses === null || maxUses === undefined || maxUses === ""
            ? null
            : Number(maxUses),
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
      include: { _count: { select: { organizations: true } } },
    });

    return NextResponse.json(coupon, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A coupon with this code already exists." },
        { status: 409 }
      );
    }
    const status = error instanceof Error && "status" in error ? (error as { status: number }).status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}
