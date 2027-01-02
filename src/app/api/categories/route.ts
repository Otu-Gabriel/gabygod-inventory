import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { resolveBranchScope } from "@/lib/branch";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_CATEGORIES) &&
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_INVENTORY) &&
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_SALES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const searchParams = request.nextUrl.searchParams;
    const inventoryScope = searchParams.get("inventoryScope") === "true";
    const branchScope = inventoryScope
      ? await resolveBranchScope({
          organizationId: orgId,
          userId: ctx.userId,
          role: ctx.userRole,
          permissions: ctx.userPermissions,
          request,
          allowConsolidated: true,
        })
      : null;
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "10");
    const skip = (page - 1) * limit;
    const search = searchParams.get("search") || "";

    const where: any = { organizationId: ctx.organizationId };
    const visibleProductWhere = branchScope?.mode === "branch"
      ? {
          organizationId: orgId,
          branchStocks: {
            some: { branchId: branchScope.branchId, isVisible: true },
          },
        }
      : branchScope
        ? {
            organizationId: orgId,
            branchStocks: {
              some: {
                isVisible: true,
                branch: { organizationId: orgId, isActive: true },
              },
            },
          }
        : null;
    if (visibleProductWhere) {
      where.products = { some: visibleProductWhere };
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    const [categories, total] = await Promise.all([
      prisma.category.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: "asc" },
        include: {
          _count: {
            select: {
              brands: true,
              products: visibleProductWhere
                ? { where: visibleProductWhere }
                : true,
            },
          },
        },
      }),
      prisma.category.count({ where }),
    ]);

    return NextResponse.json({
      categories,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching categories:", error);
    return NextResponse.json(
      { error: "Failed to fetch categories" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_CATEGORIES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const body = await request.json();
    const { name, description } = body;

    if (!name) {
      return NextResponse.json(
        { error: "Category name is required" },
        { status: 400 }
      );
    }

    const existingCategory = await prisma.category.findFirst({
      where: { organizationId: ctx.organizationId, name },
    });

    if (existingCategory) {
      return NextResponse.json(
        { error: "Category already exists" },
        { status: 400 }
      );
    }

    const category = await prisma.category.create({
      data: {
        organizationId: ctx.organizationId,
        name,
        description: description || null,
      },
    });

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.categoryCreated(
      ctx.userId,
      category.id,
      category.name,
      metadata
    );

    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creating category:", error);
    return NextResponse.json(
      { error: "Failed to create category" },
      { status: 500 }
    );
  }
}
