import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/tenant";
import { hasPlatformPermission } from "@/lib/auth";
import { OrganizationStatus, PlatformPermission } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requirePlatformAdmin();
    if (
      !hasPlatformPermission(
        ctx.session.user.platformPermissions,
        PlatformPermission.MANAGE_TENANTS
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const search = request.nextUrl.searchParams.get("search") ?? "";
    const tenants = await prisma.organization.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { slug: { contains: search, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        plan: { select: { id: true, name: true, amount: true } },
        _count: { select: { users: true, products: true, sales: true } },
      },
    });

    return NextResponse.json(tenants);
  } catch (error) {
    const status = error instanceof Error && "status" in error ? (error as { status: number }).status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requirePlatformAdmin();
    if (
      !hasPlatformPermission(
        ctx.session.user.platformPermissions,
        PlatformPermission.MANAGE_TENANTS
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { organizationId, status } = await request.json();
    if (!organizationId || !status) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const updated = await prisma.organization.update({
      where: { id: organizationId },
      data: { status: status as OrganizationStatus },
    });

    return NextResponse.json(updated);
  } catch (error) {
    const status = error instanceof Error && "status" in error ? (error as { status: number }).status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}
