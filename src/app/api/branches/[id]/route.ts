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

function isProductAssignment(value: unknown): value is ProductAssignment {
  if (!value || typeof value !== "object") return false;
  const assignment = value as Record<string, unknown>;
  return (
    typeof assignment.productId === "string" &&
    assignment.productId.length > 0 &&
    (assignment.isVisible === undefined ||
      typeof assignment.isVisible === "boolean") &&
    (assignment.stock === undefined ||
      (typeof assignment.stock === "number" &&
        Number.isInteger(assignment.stock) &&
        assignment.stock >= 0)) &&
    (assignment.minStock === undefined ||
      (typeof assignment.minStock === "number" &&
        Number.isInteger(assignment.minStock) &&
        assignment.minStock >= 0)) &&
    (assignment.price === undefined ||
      assignment.price === null ||
      (typeof assignment.price === "number" &&
        Number.isFinite(assignment.price) &&
        assignment.price >= 0))
  );
}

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

    const products = await prisma.product.findMany({
      where: { organizationId: orgId },
      orderBy: [
        { categoryRecord: { name: "asc" } },
        { category: "asc" },
        { name: "asc" },
      ],
      select: {
        id: true,
        name: true,
        sku: true,
        category: true,
        categoryId: true,
        price: true,
        categoryRecord: { select: { name: true } },
        branchStocks: {
          where: { branchId: id },
          select: {
            isVisible: true,
            stock: true,
            minStock: true,
            price: true,
          },
          take: 1,
        },
      },
    });

    return NextResponse.json({
      branchId: id,
      isDefault: branch.isDefault,
      isActive: branch.isActive,
      products: products.map((product) => {
        const branchProduct = product.branchStocks[0];
        return {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          category: product.category,
          categoryId: product.categoryId,
          categoryName:
            product.categoryRecord?.name || product.category || "Uncategorized",
          catalogPrice: Number(product.price),
          isVisible: branchProduct?.isVisible ?? false,
          stock: branchProduct?.stock ?? 0,
          minStock: branchProduct?.minStock ?? 0,
          price: branchProduct?.price ?? null,
          effectivePrice: Number(branchProduct?.price ?? product.price),
        };
      }),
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

    let productAssignments: ProductAssignment[] | undefined;
    if (body.productAssignments !== undefined) {
      if (
        !Array.isArray(body.productAssignments) ||
        !body.productAssignments.every(isProductAssignment)
      ) {
        return NextResponse.json(
          { error: "Invalid product assignment values" },
          { status: 400 }
        );
      }
      productAssignments = body.productAssignments;
    }

    if (productAssignments) {
      const validProducts = await prisma.product.findMany({
        where: {
          organizationId: orgId,
          id: { in: productAssignments.map((assignment) => assignment.productId) },
        },
        select: { id: true },
      });
      if (validProducts.length !== new Set(productAssignments.map((a) => a.productId)).size) {
        return NextResponse.json(
          { error: "One or more products do not belong to this organization" },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.branch.update({
        where: { id },
        data: update,
      });

      if (productAssignments) {
        const existing = await tx.branchProduct.findMany({
          where: { branchId: id },
          select: { productId: true },
        });
        const assignedIds = new Set(productAssignments.map((a) => a.productId));
        const toHide = existing.filter((r) => !assignedIds.has(r.productId));
        if (toHide.length > 0) {
          await tx.branchProduct.updateMany({
            where: { branchId: id, productId: { in: toHide.map((r) => r.productId) } },
            data: { isVisible: false },
          });
        }

        for (const a of productAssignments) {
          await tx.branchProduct.upsert({
            where: { branchId_productId: { branchId: id, productId: a.productId } },
            create: {
              branchId: id,
              productId: a.productId,
              stock: a.stock ?? 0,
              minStock: a.minStock ?? 0,
              price: a.price ?? null,
              isVisible: a.isVisible ?? true,
            },
            update: {
              isVisible: a.isVisible ?? true,
              stock: a.stock !== undefined ? Math.max(0, a.stock) : undefined,
              minStock: a.minStock !== undefined ? Math.max(0, a.minStock) : undefined,
              price: a.price,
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
