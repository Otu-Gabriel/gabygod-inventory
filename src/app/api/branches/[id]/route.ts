import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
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

    const orgId = ctx.organizationId;
    const body = await request.json();

    const branch = await prisma.branch.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!branch) {
      return NextResponse.json({ error: "Branch not found" }, { status: 404 });
    }

    const update: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) {
        return NextResponse.json({ error: "Branch name is required" }, { status: 400 });
      }
      update.name = name;
    }
    if (body.code !== undefined) {
      update.code = body.code ? String(body.code).trim() : null;
    }
    if (body.address !== undefined) {
      update.address = body.address ? String(body.address).trim() : null;
    }
    if (body.isActive !== undefined) {
      update.isActive = Boolean(body.isActive);
    }

    const updated = await prisma.branch.update({
      where: { id },
      data: update,
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating branch:", error);
    return NextResponse.json({ error: "Failed to update branch" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession({ request });
    if (!userCanManageBranches(ctx.userPermissions)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const branch = await prisma.branch.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!branch) {
      return NextResponse.json({ error: "Branch not found" }, { status: 404 });
    }

    if (branch.isDefault) {
      return NextResponse.json(
        { error: "Cannot delete the default branch" },
        { status: 400 }
      );
    }

    // Check if branch has sales or expenses
    const [salesCount, expensesCount] = await Promise.all([
      prisma.sale.count({ where: { branchId: id } }),
      prisma.expense.count({ where: { branchId: id } }),
    ]);

    if (salesCount > 0 || expensesCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete branch with ${salesCount} sale(s) and ${expensesCount} expense(s). Deactivate it instead.`,
        },
        { status: 400 }
      );
    }

    await prisma.branch.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting branch:", error);
    return NextResponse.json({ error: "Failed to delete branch" }, { status: 500 });
  }
}
