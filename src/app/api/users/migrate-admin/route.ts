import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.MANAGE_USERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const allPermissions = Object.values(Permission);

    const result = await prisma.user.updateMany({
      where: {
        organizationId: ctx.organizationId,
        role: "ADMIN",
      },
      data: {
        permissions: allPermissions,
      },
    });

    return NextResponse.json({
      message: `Updated ${result.count} admin user(s) with all permissions`,
      permissions: allPermissions,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error migrating admin permissions:", error);
    return NextResponse.json(
      { error: "Failed to migrate admin permissions" },
      { status: 500 }
    );
  }
}
