import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import { resolveOperationalBranchId } from "@/lib/branch";
import { syncProductStockFromBranches } from "@/lib/branch-bootstrap";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EDIT_INVENTORY)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const branchId = await resolveOperationalBranchId({
      organizationId: orgId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
    });

    const body = await request.json();
    const { quantity, notes } = body;

    if (!quantity || isNaN(quantity) || quantity <= 0) {
      return NextResponse.json(
        { error: "Valid quantity is required" },
        { status: 400 }
      );
    }

    // Get current product
    const currentProduct = await prisma.product.findFirst({ where: { id: id, organizationId: orgId },
      include: {
        brand: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!currentProduct) {
      return NextResponse.json(
        { error: "Product not found" },
        { status: 404 }
      );
    }

    const qty = parseInt(quantity, 10);
    const branchRow = await prisma.branchProduct.findUnique({
      where: { branchId_productId: { branchId, productId: id } },
    });
    const previousStock = branchRow?.stock ?? 0;
    const newStock = previousStock + qty;

    const updatedBranchProduct = await prisma.branchProduct.upsert({
      where: { branchId_productId: { branchId, productId: id } },
      create: {
        branchId,
        productId: id,
        stock: newStock,
        minStock: branchRow?.minStock ?? currentProduct.minStock,
      },
      update: { stock: newStock },
    });

    await syncProductStockFromBranches(id);

    const updatedProduct = await prisma.product.findFirst({
      where: { id },
      include: {
        brand: { select: { id: true, name: true } },
      },
    });

    // Log audit with stock addition details
    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.stockAdded(
      ctx.userId,
      currentProduct.id,
      currentProduct.name,
      {
        quantityAdded: qty,
        previousStock,
        newStock: updatedBranchProduct.stock,
        notes: notes || null,
      },
      metadata
    );

    return NextResponse.json({
      ...updatedProduct,
      stock: updatedBranchProduct.stock,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      const message =
        error.status === 400 &&
        error.message.includes("single branch is required")
          ? "Select a specific branch in the navbar to add stock (consolidated view is read-only for restock)."
          : error.message;
      return NextResponse.json({ error: message }, { status: error.status });
    }
    console.error("Error adding stock:", error);
    return NextResponse.json(
      { error: "Failed to add stock" },
      { status: 500 }
    );
  }
}

