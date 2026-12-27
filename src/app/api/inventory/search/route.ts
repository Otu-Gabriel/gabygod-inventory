import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission, Prisma } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { redactProductsCosts } from "@/lib/product-cost-access";
import { resolveBranchScope } from "@/lib/branch";
import { applyBranchProductToCatalog } from "@/lib/branch-product";
import {
  branchProductPriceSelectSql,
  consolidatedBranchProductJoinSql,
  singleBranchProductJoinSql,
} from "@/lib/branch-inventory-sql";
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
    const query = (searchParams.get("q") || "").trim();
    const category = searchParams.get("category") || "";
    const { page, limit } = parsePageLimit(searchParams);
    const inStockOnly = searchParams.get("inStockOnly") === "true";

    if (!query || query.length < 1) {
      return NextResponse.json({
        products: [],
        branchScope,
        pagination: { page, limit, total: 0, totalPages: 0 },
      });
    }

    const escapedQuery = query.replace(/[!%_]/g, "!$&");
    const contains = `%${escapedQuery}%`;
    const startsWith = `${escapedQuery}%`;
    const conditions: Prisma.Sql[] = [
      Prisma.sql`p."organizationId" = ${orgId}`,
      Prisma.sql`(
        p.name ILIKE ${contains} ESCAPE '!'
        OR p.sku ILIKE ${contains} ESCAPE '!'
        OR COALESCE(p.description, '') ILIKE ${contains} ESCAPE '!'
        OR p.category ILIKE ${contains} ESCAPE '!'
        OR COALESCE(c.name, '') ILIKE ${contains} ESCAPE '!'
        OR COALESCE(b.name, '') ILIKE ${contains} ESCAPE '!'
      )`,
    ];
    if (category) {
      conditions.push(
        Prisma.sql`(p.category = ${category} OR c.name = ${category})`
      );
    }
    if (inStockOnly) {
      conditions.push(Prisma.sql`bp.stock > 0`);
    }

    const branchJoin =
      branchScope.mode === "all"
        ? consolidatedBranchProductJoinSql(orgId)
        : singleBranchProductJoinSql(branchScope.branchId);
    const priceExpr = branchProductPriceSelectSql(branchScope.mode === "all");
    const whereClause = Prisma.join(conditions, " AND ");
    const fetchCap = Math.min(200, Math.max(40, limit * 5));
    const rows = await prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        sku: string;
        category: string;
        categoryId: string | null;
        price: number;
        stock: number;
        minStock: number;
        unit: string;
        baseUnit: string | null;
        variations: unknown;
        branchVariations: unknown;
        brandId: string | null;
        brandName: string | null;
      }>
    >`
      SELECT p.id,
             p.name,
             p.sku,
             COALESCE(c.name, p.category) AS category,
             p."categoryId",
             ${priceExpr} AS price,
             bp.stock,
             bp."minStock",
             p.unit,
             p."baseUnit",
             p.variations,
             ${branchScope.mode === "branch"
               ? Prisma.sql`bp.variations`
               : Prisma.sql`NULL::jsonb`} AS "branchVariations",
             b.id AS "brandId",
             b.name AS "brandName"
      FROM "Product" p
      ${branchJoin}
      LEFT JOIN "Category" c ON c.id = p."categoryId"
      LEFT JOIN "Brand" b ON b.id = p."brandId"
      WHERE ${whereClause}
      ORDER BY
        CASE
          WHEN LOWER(p.name) = LOWER(${query}) THEN 1
          WHEN LOWER(p.name) LIKE LOWER(${startsWith}) ESCAPE '!' THEN 2
          WHEN LOWER(p.sku) = LOWER(${query}) THEN 3
          WHEN LOWER(p.sku) LIKE LOWER(${startsWith}) ESCAPE '!' THEN 4
          WHEN LOWER(p.name) LIKE LOWER(${contains}) ESCAPE '!' THEN 5
          WHEN LOWER(p.sku) LIKE LOWER(${contains}) ESCAPE '!' THEN 6
          WHEN LOWER(COALESCE(p.description, '')) LIKE LOWER(${contains}) ESCAPE '!' THEN 7
          WHEN LOWER(COALESCE(c.name, p.category)) LIKE LOWER(${contains}) ESCAPE '!' THEN 8
          ELSE 9
        END,
        bp.stock DESC,
        p.name ASC
      LIMIT ${fetchCap}
    `;
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const pageRows = rows.slice((safePage - 1) * limit, safePage * limit);
    const pagedProducts = pageRows.map((row) => {
      const product = applyBranchProductToCatalog(
        {
          id: row.id,
          name: row.name,
          sku: row.sku,
          category: row.category,
          categoryId: row.categoryId,
          price: Number(row.price),
          stock: Number(row.stock),
          minStock: Number(row.minStock),
          unit: row.unit,
          baseUnit: row.baseUnit ?? "item",
          variations: row.variations ?? [],
          brand: row.brandId
            ? { id: row.brandId, name: row.brandName ?? "" }
            : null,
        },
        {
          stock: Number(row.stock),
          minStock: Number(row.minStock),
          price: Number(row.price),
          variations: row.branchVariations,
        }
      );
      return product;
    });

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


