import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { assertUserCanAccessBranch } from "@/lib/branch";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession({ request });

    const branch = await prisma.branch.findFirst({
      where: { id, organizationId: ctx.organizationId },
    });
    if (!branch) {
      return NextResponse.json({ error: "Branch not found" }, { status: 404 });
    }

    await assertUserCanAccessBranch(
      ctx.organizationId,
      ctx.userId,
      ctx.userRole,
      ctx.userPermissions,
      branch.id
    );

    const includeHidden =
      request.nextUrl.searchParams.get("includeHidden") === "true";

    const where: any = { branchId: branch.id };
    if (!includeHidden) {
      where.isVisible = true;
    }

    const branchProducts = await prisma.branchProduct.findMany({
      where,
      select: {
        productId: true,
        isVisible: true,
        stock: true,
        minStock: true,
        price: true,
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            price: true,
            category: true,
            categoryId: true,
            categoryRecord: {
              select: { id: true, name: true },
            },
          },
        },
      },
      orderBy: [{ product: { categoryRecord: { name: "asc" } } }, { product: { name: "asc" } }],
    });

    // Group products by category
    const categoryMap = new Map<string, {
      categoryId: string | null;
      categoryName: string;
      products: Array<{
        productId: string;
        productName: string;
        sku: string;
        catalogPrice: number;
        isVisible: boolean;
        stock: number;
        minStock: number;
        branchPrice: number | null;
        effectivePrice: number;
      }>;
    }>();

    for (const bp of branchProducts) {
      const catName = bp.product.categoryRecord?.name || bp.product.category || "Uncategorized";
      const catId = bp.product.categoryId ?? null;

      if (!categoryMap.has(catName)) {
        categoryMap.set(catName, {
          categoryId: catId,
          categoryName: catName,
          products: [],
        });
      }

      const effectivePrice = bp.price ?? bp.product.price;

      categoryMap.get(catName)!.products.push({
        productId: bp.product.id,
        productName: bp.product.name,
        sku: bp.product.sku,
        catalogPrice: Number(bp.product.price),
        isVisible: bp.isVisible,
        stock: bp.stock,
        minStock: bp.minStock,
        branchPrice: bp.price ?? null,
        effectivePrice,
      });
    }

    const categories = Array.from(categoryMap.values()).sort((a, b) =>
      a.categoryName.localeCompare(b.categoryName)
    );

    return NextResponse.json({
      branch: {
        id: branch.id,
        name: branch.name,
        code: branch.code,
        address: branch.address,
        isDefault: branch.isDefault,
        isActive: branch.isActive,
        createdAt: branch.createdAt,
      },
      categories,
      totalProducts: categories.reduce((sum, c) => sum + c.products.length, 0),
      visibleProducts: categories.reduce(
        (sum, c) => sum + c.products.filter((p) => p.isVisible).length,
        0
      ),
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching branch detail:", error);
    return NextResponse.json({ error: "Failed to load branch details" }, { status: 500 });
  }
}
