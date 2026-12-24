import { NextRequest, NextResponse } from "next/server";
import { Permission, Prisma } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  assertUserCanAccessBranch,
  resolveOperationalBranchId,
} from "@/lib/branch";
import { prisma } from "@/lib/prisma";
import { applyBranchProductToCatalog } from "@/lib/branch-product";
import {
  normalizeVariationsForStorage,
  derivePrimaryPriceFromVariations,
} from "@/lib/product-variations";
import { syncProductStockFromBranches } from "@/lib/branch-bootstrap";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string }> }
) {
  try {
    const { productId } = await params;
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INVENTORY)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const branchId =
      request.nextUrl.searchParams.get("branchId") ??
      (await resolveOperationalBranchId({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        role: ctx.userRole,
        permissions: ctx.userPermissions,
        request,
      }));

    const product = await prisma.product.findFirst({
      where: { id: productId, organizationId: ctx.organizationId },
    });
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const branchRow = await prisma.branchProduct.findUnique({
      where: { branchId_productId: { branchId, productId } },
    });

  return NextResponse.json({
      product: applyBranchProductToCatalog(
        product as Parameters<typeof applyBranchProductToCatalog>[0],
        branchRow
      ),
      branchId,
      overrides: branchRow
        ? {
            price: branchRow.price,
            variations: branchRow.variations,
          }
        : null,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to load branch product" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string }> }
) {
  try {
    const { productId } = await params;
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EDIT_INVENTORY)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const branchId = String(body.branchId ?? "").trim();
    if (!branchId) {
      return NextResponse.json({ error: "branchId is required" }, { status: 400 });
    }

    await assertUserCanAccessBranch(
      ctx.organizationId,
      ctx.userId,
      ctx.userRole,
      ctx.userPermissions,
      branchId
    );

    const product = await prisma.product.findFirst({
      where: { id: productId, organizationId: ctx.organizationId },
    });
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const branch = await prisma.branch.findFirst({
      where: { id: branchId, organizationId: ctx.organizationId, isActive: true },
    });
    if (!branch) {
      return NextResponse.json({ error: "Branch not found" }, { status: 404 });
    }

    const update: {
      stock?: number;
      minStock?: number;
      price?: number | null;
      variations?: Prisma.InputJsonValue | typeof Prisma.DbNull;
      isVisible?: boolean;
    } = {};

    if (body.isVisible !== undefined) {
      update.isVisible = Boolean(body.isVisible);
    }
    if (body.stock !== undefined) {
      update.stock = Math.max(0, parseInt(String(body.stock), 10) || 0);
    }
    if (body.minStock !== undefined) {
      update.minStock = Math.max(0, parseInt(String(body.minStock), 10) || 0);
    }
    if (body.clearPriceOverride) {
      update.price = null;
    } else if (body.price !== undefined && body.price !== null && body.price !== "") {
      update.price = parseFloat(String(body.price));
    }
    if (body.clearVariationsOverride) {
      update.variations = Prisma.DbNull;
    } else if (body.variations !== undefined) {
      const normalized = normalizeVariationsForStorage(body.variations);
      update.variations = normalized as unknown as Prisma.InputJsonValue;
      if (update.price === undefined && body.price === undefined) {
        update.price = derivePrimaryPriceFromVariations(normalized);
      }
    }

    const row = await prisma.branchProduct.upsert({
      where: { branchId_productId: { branchId, productId } },
      create: {
        branchId,
        productId,
        stock: update.stock ?? 0,
        minStock: update.minStock ?? 0,
        price: update.price ?? null,
        variations:
          update.variations === Prisma.DbNull
            ? undefined
            : (update.variations as Prisma.InputJsonValue | undefined),
        isVisible: update.isVisible ?? true,
      },
      update,
    });

    await syncProductStockFromBranches(productId);

    return NextResponse.json({ branchProduct: row });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to update branch product" }, { status: 500 });
  }
}