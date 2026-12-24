import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { resolveBranchScope } from "@/lib/branch";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_DASHBOARD)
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
    const branchId =
      branchScope.mode === "branch" ? branchScope.branchId : null;
    const branchFilter = branchId
      ? Prisma.sql`AND bp."branchId" = ${branchId} AND bp."isVisible" = true`
      : Prisma.sql`AND bp."isVisible" = true`;

    const searchParams = request.nextUrl.searchParams;
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get("limit") || "8", 10))
    );
    const skip = (page - 1) * limit;

    const [countResult, rows] = await Promise.all([
      prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM "BranchProduct" bp
      INNER JOIN "Product" p ON p.id = bp."productId"
      WHERE p."organizationId" = ${orgId}
        ${branchFilter}
        AND bp.stock <= bp."minStock"
    `,
      prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        sku: string;
        stock: number;
        minStock: number;
        category: string;
      }>
    >`
      SELECT p.id, p.name, p.sku, bp.stock, bp."minStock" AS "minStock", p.category
      FROM "BranchProduct" bp
      INNER JOIN "Product" p ON p.id = bp."productId"
      WHERE p."organizationId" = ${orgId}
        ${branchFilter}
        AND bp.stock <= bp."minStock"
      ORDER BY bp.stock ASC, p.name ASC
      LIMIT ${limit} OFFSET ${skip}
    `,
    ]);
    const total = Number(countResult[0]?.count ?? 0);

    const products = rows.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      stock: Number(p.stock),
      minStock: Number(p.minStock),
      category: p.category,
    }));

    return NextResponse.json({
      products,
      branchId,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Dashboard low-stock:", error);
    return NextResponse.json(
      { error: "Failed to load low stock products" },
      { status: 500 }
    );
  }
}