import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redactProductsCosts } from "@/lib/product-cost-access";
import { withLiveProductCategory } from "@/lib/product-category";
import { resolveBranchScope } from "@/lib/branch";
import { applyInventoryBranchMerge } from "@/lib/branch-inventory";
import { parsePageLimit } from "@/lib/api-pagination";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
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

    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get("q") || "";
    const category = searchParams.get("category") || "";
    const { page, limit, skip } = parsePageLimit(searchParams);
    const inStockOnly = searchParams.get("inStockOnly") === "true";

    if (!query || query.length < 1) {
      return NextResponse.json({
        products: [],
        branchScope,
        pagination: { page, limit, total: 0, totalPages: 0 },
      });
    }

    const queryLower = query.toLowerCase();

    const where: any = {
      organizationId: orgId,
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { sku: { contains: query, mode: "insensitive" } },
        { description: { contains: query, mode: "insensitive" } },
        { category: { contains: query, mode: "insensitive" } },
        {
          brand: {
            name: { contains: query, mode: "insensitive" },
          },
        },
      ],
    };

    if (category) {
      where.category = category;
    }

    const fetchCap = Math.min(200, Math.max(40, limit * 5));
    const allProducts = await prisma.product.findMany({
      where,
      take: fetchCap,
      orderBy: [{ stock: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        sku: true,
        description: true,
        category: true,
        categoryId: true,
        categoryRecord: { select: { id: true, name: true } },
        price: true,
        stock: true,
        minStock: true,
        unit: true,
        baseUnit: true,
        variations: true,
        brand: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    let branchMerged = await applyInventoryBranchMerge(
      branchScope,
      orgId,
      allProducts
    );
    if (inStockOnly) {
      branchMerged = branchMerged.filter((p) => p.stock > 0);
    }

    const rankedProducts = branchMerged
      .map((product) => {
        const nameLower = product.name.toLowerCase();
        const skuLower = product.sku.toLowerCase();
        const categoryLower = (
          product.categoryRecord?.name || product.category
        ).toLowerCase();
        const brandNameLower = product.brand?.name.toLowerCase() || "";
        const descriptionLower = (product.description || "").toLowerCase();

        let priority = 999;

        if (nameLower === queryLower) {
          priority = 1;
        } else if (nameLower.startsWith(queryLower)) {
          priority = 2;
        } else if (skuLower === queryLower) {
          priority = 3;
        } else if (skuLower.startsWith(queryLower)) {
          priority = 4;
        } else if (nameLower.includes(queryLower)) {
          priority = 5;
        } else if (skuLower.includes(queryLower)) {
          priority = 6;
        } else if (descriptionLower.includes(queryLower)) {
          priority = 7;
        } else if (categoryLower.includes(queryLower)) {
          priority = 8;
        } else if (brandNameLower.includes(queryLower)) {
          priority = 9;
        }

        return { product, priority };
      })
      .sort((a, b) => {
        if (a.priority !== b.priority) {
          return a.priority - b.priority;
        }
        if (a.product.stock !== b.product.stock) {
          return b.product.stock - a.product.stock;
        }
        return a.product.name.localeCompare(b.product.name);
      })
      .map((item) =>
        withLiveProductCategory(
          item.product as Parameters<typeof withLiveProductCategory>[0]
        )
      );

    const total = rankedProducts.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const safeSkip = (safePage - 1) * limit;
    const pagedProducts = rankedProducts.slice(safeSkip, safeSkip + limit);

    return NextResponse.json({
      products: redactProductsCosts(
        pagedProducts as Record<string, unknown>[],
        canViewCost
      ),
      branchScope,
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error searching products:", error);
    return NextResponse.json(
      { error: "Failed to search products" },
      { status: 500 }
    );
  }
}


