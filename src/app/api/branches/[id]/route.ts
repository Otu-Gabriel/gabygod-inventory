import { NextRequest, NextResponse } from "next/server";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { userCanManageBranches } from "@/lib/branch";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession({ request });
    if (!userCanManageBranches(ctx.userPermissions)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const branch = await prisma.branch.findFirst({
      where: { id, organizationId: ctx.organizationId },
    });
    if (!branch) {
      return NextResponse.json({ error: "Branch not found" }, { status: 404 });
    }

    const body = await request.json();
    const data: {
      name?: string;
      code?: string | null;
      address?: string | null;
      isActive?: boolean;
    } = {};

    if (body.name != null) {
      const name = String(body.name).trim();
      if (!name) {
        return NextResponse.json({ error: "Name cannot be empty" }, { status: 400 });
      }
      data.name = name;
    }
    if (body.code !== undefined) {
      data.code = body.code ? String(body.code).trim() : null;
    }
    if (body.address !== undefined) {
      data.address = body.address ? String(body.address).trim() : null;
    }
    if (body.isActive !== undefined) {
      if (branch.isDefault && body.isActive === false) {
        return NextResponse.json(
          { error: "The default branch cannot be deactivated" },
          { status: 400 }
        );
      }
      data.isActive = Boolean(body.isActive);
    }

    const updated = await prisma.branch.update({
      where: { id },
      data,
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to update branch" }, { status: 500 });
  }
}