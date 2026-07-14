import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/tenant";
import { hasPlatformPermission } from "@/lib/auth";
import { PlatformPermission } from "@prisma/client";
import { deleteOrganizationById } from "@/lib/organization-delete";

type RouteContext = { params: Promise<{ id: string }> };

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

async function requireTenantsPermission() {
  const ctx = await requirePlatformAdmin();
  if (
    !hasPlatformPermission(
      ctx.session.user.platformPermissions,
      PlatformPermission.MANAGE_TENANTS
    )
  ) {
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }
  return ctx;
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await requireTenantsPermission();
    const { id } = await context.params;

    const organization = await deleteOrganizationById(id);

    return NextResponse.json({
      success: true,
      deleted: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
