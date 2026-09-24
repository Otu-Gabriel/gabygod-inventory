import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import {
  parseInventoryPricingFilter,
  productMatchesPricingFilter,
} from "@/lib/inventory-pricing-filter";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EXPORT_REPORTS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;


    await requireLimit(orgId, "exports");
    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const searchParams = request.nextUrl.searchParams;
    const search = searchParams.get("search") || "";
    const category = searchParams.get("category") || "";
    const stockStatus = searchParams.get("stockStatus") || "";
    const pricingFilter = parseInventoryPricingFilter(
      searchParams.get("pricing"),
      canViewCost
    );

    // Build where clause (same logic as GET /api/inventory)
    const where: any = { organizationId: orgId };
    const andFilters: object[] = [];
    if (search) {
      andFilters.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { sku: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      });
    }
    if (category) {
      andFilters.push({
        OR: [{ category }, { categoryRecord: { name: category } }],
      });
    }
    if (andFilters.length) {
      where.AND = andFilters;
    }
    
    // Filter by stock status
    if (stockStatus === "out_of_stock") {
      where.stock = 0;
    } else if (stockStatus === "low_stock") {
      where.stock = { gt: 0 };
    } else if (stockStatus === "in_stock") {
      where.stock = { gt: 0 };
    }

    // Fetch all products matching filters (no pagination for export)
    let products = await prisma.product.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        brand: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Apply stock status filtering for low_stock and in_stock
    if (stockStatus === "low_stock") {
      products = products.filter((p) => p.stock > 0 && p.stock <= p.minStock);
    } else if (stockStatus === "in_stock") {
      products = products.filter((p) => p.stock > p.minStock);
    }
    if (pricingFilter) {
      products = products.filter((p) =>
        productMatchesPricingFilter(p, pricingFilter)
      );
    }

    // Convert to CSV format
    const csvRows = [];
    
    // Header row
    const header = [
      "Name",
      "SKU",
      "Description",
      "Category",
      "Brand",
      "Price",
      ...(canViewCost ? (["Cost"] as const) : []),
      "Stock",
      "Min Stock",
      "Unit",
      "Status",
      "Image URL",
    ];
    csvRows.push(header.join(","));

    // Data rows
    products.forEach((product) => {
      let status = "In Stock";
      if (product.stock === 0) {
        status = "Out of Stock";
      } else if (product.stock <= product.minStock) {
        status = "Low Stock";
      }

      const cells = [
        `"${product.name}"`,
        product.sku,
        product.description ? `"${product.description.replace(/"/g, '""')}"` : "",
        product.category,
        product.brand?.name || "",
        product.price.toString(),
        ...(canViewCost ? [product.cost?.toString() || ""] : []),
        product.stock.toString(),
        product.minStock.toString(),
        product.unit,
        status,
        product.imageUrl || "",
      ];
      csvRows.push(cells.join(","));
    });

    const csvContent = csvRows.join("\n");

    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="products-export-${new Date().toISOString().split("T")[0]}.csv"`,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error exporting inventory:", error);
    return NextResponse.json(
      { error: "Failed to export inventory" },
      { status: 500 }
    );
  }
}








