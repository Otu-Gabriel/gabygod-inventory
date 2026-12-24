import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { userCanManageBranches } from "@/lib/branch";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type ProductAssignment = {
  productId: string;
  isVisible?: boolean;
  stock?: number;
  minStock?: number;
  price?: number | null;
};

export async function GET(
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

    const rows = await prisma.branchProduct.findMany({
      where: { branchId: id },
      select: {
        productId: true,
        isVisible: true,
        stock: true,
        minStock: true,
        price: true,
      },
    });

    return NextResponse.json({
      branchId: id,
      isDefault: branch.isDefault,
      isActive: branch.isActive,
      products: rows.map((r) => ({
        productId: r.productId,
        isVisible: r.isVisible,
        stock: r.stock,
        minStock: r.minStock,
        price: r.price,
      })),
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching branch products:", error);
    return NextResponse.json(
      { error: "Failed to fetch branch products" },
      { status: 500 }
    );
  }
}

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

    const productAssignments: ProductAssignment[] | undefined =
      Array.isArray(body.productAssignments)
        ? body.productAssignments.filter(
            (a: ProductAssignment) => typeof a.productId === "string"
          )
        : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.branch.update({
        where: { id },
        data: update,
      });

      if (productAssignments) {
        // Load current branch product rows to know what to hide
        const existing = await tx.branchProduct.findMany({
          where: { branchId: id },
          select: { productId: true },
        });
        const existingProductIds = new Set(existing.map((r) => r.productId));

        const visibleProductIds = new Set(
          productAssignments.filter((a) => a.isVisible !== false).map((a) => a.productId)
        );

        // Hide products that are not in the visible set
        const toHide = existing.filter((r) => !visibleProductIds.has(r.productId));
        if (toHide.length > 0) {
          await tx.branchProduct.updateMany({
            where: { branchId: id, productId: { in: toHide.map((r) => r.productId) } },
            data: { isVisible: false },
          });
        }

        // Upsert visible products
        for (const a of productAssignments) {
          if (a.isVisible === false) continue; // already handled above
          await tx.branchProduct.upsert({
            where: { branchId_productId: { branchId: id, productId: a.productId } },
            create: {
              branchId: id,
              productId: a.productId,
              stock: a.stock ?? 0,
              minStock: a.minStock ?? 0,
              price: a.price ?? null,
              isVisible: true,
            },
            update: {
              isVisible: true,
              stock: a.stock !== undefined ? Math.max(0, a.stock) : undefined,
              minStock: a.minStock !== undefined ? Math.max(0, a.minStock) : undefined,
              price: a.price !== undefined ? a.price : undefined,
            },
          });
        }
      }

      return result;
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

export async function POST(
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

    const body = await request.json();
    const action = String(body.action ?? "");

    if (action === "deactivate") {
      if (branch.isDefault) {
        return NextResponse.json(
          { error: "Cannot deactivate the default (Main) branch" },
          { status: 400 }
        );
      }
      const updated = await prisma.branch.update({
        where: { id },
        data: { isActive: false },
      });
      return NextResponse.json({ success: true, branch: updated });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error processing branch action:", error);
    return NextResponse.json({ error: "Failed to process branch action" }, { status: 500 });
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
        { error: "Cannot delete the default (Main) branch. You can rename it instead." },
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
          canDeactivate: true,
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
