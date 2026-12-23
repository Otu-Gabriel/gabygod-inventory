import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import {
  applyCostEditPolicyToVariations,
  redactProductCostFields,
} from "@/lib/product-cost-access";
import {
  deriveBaseUnitFromVariations,
  derivePrimaryPriceFromVariations,
} from "@/lib/product-variations";
import { Prisma } from "@prisma/client";
import { withLiveProductCategory } from "@/lib/product-category";
import {
  isProductSaleRelationError,
  productSoldDeleteMessage,
} from "@/lib/inventory-product-errors";
import { resolveBranchScope, resolveOperationalBranchId } from "@/lib/branch";
import { syncProductStockFromBranches } from "@/lib/branch-bootstrap";
import {
  getBranchMergedProduct,
  getConsolidatedMergedProduct,
} from "@/lib/branch-inventory";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INVENTORY)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const branchScope = await resolveBranchScope({
      organizationId: orgId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
      allowConsolidated: true,
    });

    const catalogProduct = await prisma.product.findFirst({
      where: { id: id, organizationId: orgId },
      include: {
        brand: {
          select: {
            id: true,
            name: true,
          },
        },
        categoryRecord: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!catalogProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const merged =
      branchScope.mode === "all"
        ? await getConsolidatedMergedProduct(orgId, catalogProduct)
        : await getBranchMergedProduct(branchScope.branchId, catalogProduct);
    const product = { ...catalogProduct, ...merged };

    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const payload = canViewCost
      ? withLiveProductCategory(product)
      : redactProductCostFields({
          ...(withLiveProductCategory(product) as unknown as Record<
            string,
            unknown
          >),
        });

    return NextResponse.json({
      ...payload,
      branchScope,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching product:", error);
    return NextResponse.json(
      { error: "Failed to fetch product" },
      { status: 500 }
    );
  }
}

export async function PUT(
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
    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );
    const canEditCost = hasPermission(
      ctx.session.user.permissions,
      Permission.EDIT_PRODUCT_COST
    );

    const body = await request.json();
    const {
      name,
      description,
      sku,
      categoryId,
      brandId,
      price,
      cost,
      baseUnit,
      variations,
      stock,
      minStock,
      unit,
      imageUrl,
    } = body;

    // Check if SKU is being changed and if it already exists
    if (sku) {
      const existingProduct = await prisma.product.findFirst({ where: { organizationId: orgId, sku } });

      if (existingProduct && existingProduct.id !== id) {
        return NextResponse.json(
          { error: "SKU already exists" },
          { status: 400 }
        );
      }
    }

    // Get category name from categoryId if provided
    let categoryName = undefined;
    if (categoryId) {
      const category = await prisma.category.findFirst({ where: { id: categoryId, organizationId: orgId },
      });

      if (!category) {
        return NextResponse.json(
          { error: "Category not found" },
          { status: 400 }
        );
      }
      categoryName = category.name;
    }

    // Validate brand if provided
    if (brandId) {
      const brand = await prisma.brand.findFirst({ where: { id: brandId, organizationId: orgId },
      });

      if (!brand) {
        return NextResponse.json(
          { error: "Brand not found" },
          { status: 400 }
        );
      }

      // Get current product to check category if categoryId not provided
      let targetCategoryId = categoryId;
      if (!targetCategoryId) {
        const currentProduct = await prisma.product.findFirst({ where: { id: id, organizationId: orgId },
        });
        if (currentProduct) {
          targetCategoryId =
            currentProduct.categoryId ||
            (
              await prisma.category.findFirst({
                where: { name: currentProduct.category, organizationId: orgId },
                select: { id: true },
              })
            )?.id;
        }
      }

      if (
        targetCategoryId &&
        brand.categoryId &&
        brand.categoryId !== targetCategoryId
      ) {
        return NextResponse.json(
          { error: "This brand is tied to a different category" },
          { status: 400 }
        );
      }
    }

    // Get old product data for audit
    const oldProduct = await prisma.product.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!oldProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    let variationsPayload: Prisma.InputJsonValue | undefined;
    let derivedPrice: number | undefined;
    let derivedBaseUnit: string | undefined;
    if (variations !== undefined) {
      const normalized = applyCostEditPolicyToVariations(
        variations,
        oldProduct,
        canEditCost
      );
      if (normalized.length === 0) {
        return NextResponse.json(
          { error: "At least one valid variation is required" },
          { status: 400 }
        );
      }
      variationsPayload = normalized as unknown as Prisma.InputJsonValue;
      derivedBaseUnit = deriveBaseUnitFromVariations(normalized);
      derivedPrice = derivePrimaryPriceFromVariations(normalized);
    }

    const parsedStock =
      stock !== undefined
        ? parseInt(String(stock).trim() || "0", 10) || 0
        : undefined;
    const parsedMinStock =
      minStock !== undefined
        ? parseInt(String(minStock).trim() || "0", 10) || 0
        : undefined;

    const product = await prisma.product.update({ where: { id: id, organizationId: orgId },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(sku && { sku }),
        ...(categoryName && {
          category: categoryName,
          categoryId: categoryId || null,
        }),
        ...(brandId !== undefined && { brandId: brandId || null }),
        ...(price !== undefined && { price: parseFloat(price) }),
        ...(derivedPrice !== undefined && price === undefined && { price: derivedPrice }),
        ...(canEditCost &&
          cost !== undefined && {
            cost: cost ? parseFloat(String(cost)) : null,
          }),
        ...(derivedBaseUnit !== undefined && {
          baseUnit: derivedBaseUnit,
          unit: derivedBaseUnit,
        }),
        ...(variationsPayload !== undefined && { variations: variationsPayload }),
        ...(imageUrl !== undefined && { imageUrl: imageUrl || null }),
        ...(parsedMinStock !== undefined && { minStock: parsedMinStock }),
      },
      include: {
        brand: {
          select: {
            id: true,
            name: true,
          },
        },
        categoryRecord: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    let branchStockBefore: number | undefined;
    if (parsedStock !== undefined || parsedMinStock !== undefined) {
      const branchId = await resolveOperationalBranchId({
        organizationId: orgId,
        userId: ctx.userId,
        role: ctx.userRole,
        permissions: ctx.userPermissions,
        request,
      });
      const existingBranchRow = await prisma.branchProduct.findUnique({
        where: {
          branchId_productId: { branchId, productId: id },
        },
        select: { stock: true, minStock: true },
      });
      branchStockBefore = existingBranchRow?.stock ?? 0;

      await prisma.branchProduct.upsert({
        where: {
          branchId_productId: { branchId, productId: id },
        },
        create: {
          branchId,
          productId: id,
          stock: parsedStock ?? 0,
          minStock:
            parsedMinStock ??
            existingBranchRow?.minStock ??
            product.minStock ??
            0,
        },
        update: {
          ...(parsedStock !== undefined && { stock: parsedStock }),
          ...(parsedMinStock !== undefined && { minStock: parsedMinStock }),
        },
      });
      await syncProductStockFromBranches(id);
    }

    const branchScope = await resolveBranchScope({
      organizationId: orgId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
      allowConsolidated: true,
    });
    const catalogAfter = await prisma.product.findFirst({
      where: { id, organizationId: orgId },
      include: {
        brand: { select: { id: true, name: true } },
        categoryRecord: { select: { id: true, name: true } },
      },
    });
    const mergedForResponse = catalogAfter
      ? branchScope.mode === "all"
        ? await getConsolidatedMergedProduct(orgId, catalogAfter)
        : await getBranchMergedProduct(branchScope.branchId, catalogAfter)
      : product;
    const responseProduct = catalogAfter
      ? { ...catalogAfter, ...mergedForResponse }
      : product;

    // Log audit
    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    const changes: Record<string, any> = {};
    if (oldProduct) {
      if (name && name !== oldProduct.name) changes.name = { from: oldProduct.name, to: name };
      if (price !== undefined && parseFloat(price) !== oldProduct.price) changes.price = { from: oldProduct.price, to: parseFloat(price) };
      if (parsedStock !== undefined && branchStockBefore !== undefined) {
        if (parsedStock !== branchStockBefore) {
          changes.stock = { from: branchStockBefore, to: parsedStock };
        }
      }
    }
    await auditLogger.productUpdated(
      ctx.userId,
      product.id,
      product.name,
      changes,
      metadata
    );

    return NextResponse.json(
      canViewCost
        ? withLiveProductCategory(responseProduct)
        : redactProductCostFields({
            ...(withLiveProductCategory(responseProduct) as unknown as Record<
              string,
              unknown
            >),
          })
    );
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating product:", error);
    return NextResponse.json(
      { error: "Failed to update product" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.DELETE_INVENTORY)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    // Get product data before deletion for audit
    const product = await prisma.product.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const saleCount = await prisma.sale.count({
      where: {
        organizationId: orgId,
        items: { some: { productId: id } },
      },
    });

    if (saleCount > 0) {
      return NextResponse.json(
        { error: productSoldDeleteMessage(product.name, saleCount) },
        { status: 409 }
      );
    }

    await prisma.product.delete({ where: { id: id } });

    // Log audit
    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.productDeleted(
      ctx.userId,
      product.id,
      product.name,
      metadata
    );

    return NextResponse.json({ message: "Product deleted successfully" });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting product:", error);
    if (isProductSaleRelationError(error)) {
      return NextResponse.json(
        {
          error:
            "This product cannot be deleted because it is recorded on existing sales. Sales history keeps this product on file.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to delete product" },
      { status: 500 }
    );
  }
}

