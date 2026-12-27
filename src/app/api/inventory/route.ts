import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import { Permission, Prisma } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import {
  normalizeVariationsForStorage,
  deriveBaseUnitFromVariations,
  derivePrimaryPriceFromVariations,
} from "@/lib/product-variations";
import {
  redactProductsCosts,
  stripCostsFromVariationsInput,
  redactProductCostFields,
} from "@/lib/product-cost-access";
import { inventoryCreateErrorMessage } from "@/lib/inventory-product-errors";
import {
  productCategoryInclude,
  withLiveProductCategory,
} from "@/lib/product-category";
import { parsePageLimit } from "@/lib/api-pagination";
import {
  parseInventoryPricingFilter,
  inventoryPricingSql,
} from "@/lib/inventory-pricing-filter";
import { resolveBranchScope, resolveOperationalBranchId } from "@/lib/branch";
import { applyInventoryBranchMerge } from "@/lib/branch-inventory";
import {
  branchProductPriceSelectSql,
  consolidatedBranchProductJoinSql,
  singleBranchProductJoinSql,
} from "@/lib/branch-inventory-sql";
import { createBranchProductRowsForProduct } from "@/lib/branch-bootstrap";

function mapRawInventoryRow(p: {
  id: string;
  name: string;
  description: string | null;
  sku: string;
  category: string;
  categoryId?: string | null;
  categoryRelName?: string | null;
  brandId: string | null;
  brandName?: string | null;
  price: number;
  cost: number | null;
  baseUnit?: string | null;
  variations?: unknown;
  stock: number;
  minStock: number;
  unit: string;
  imageUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    sku: p.sku,
    category: p.categoryRelName || p.category,
    categoryId: p.categoryId || null,
    brandId: p.brandId,
    price: Number(p.price),
    cost: p.cost ? Number(p.cost) : null,
    baseUnit: p.baseUnit || "item",
    variations: p.variations || [],
    stock: Number(p.stock),
    minStock: Number(p.minStock),
    unit: p.unit,
    imageUrl: p.imageUrl,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    brand: p.brandId ? { id: p.brandId, name: p.brandName } : null,
  };
}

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
    const isConsolidated = branchScope.mode === "all";
    const branchId =
      branchScope.mode === "branch" ? branchScope.branchId : null;

    const canViewCost = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const searchParams = request.nextUrl.searchParams;
    const { page, limit, skip } = parsePageLimit(searchParams);
    const fields = searchParams.get("fields") || "";

    if (fields === "lite") {
      const requestedLiteLimit = Number.parseInt(
        searchParams.get("limit") || "",
        10
      );
      const liteLimit = Math.min(
        500,
        Math.max(1, Number.isFinite(requestedLiteLimit) ? requestedLiteLimit : limit)
      );
      const liteSkip = (page - 1) * liteLimit;
      const liteWhere = { organizationId: orgId };
      const [liteProducts, total] = await Promise.all([
        prisma.product.findMany({
          where: liteWhere,
          select: {
            id: true,
            name: true,
            sku: true,
            price: true,
            category: true,
            categoryId: true,
            categoryRecord: { select: { name: true } },
          },
          orderBy: [{ name: "asc" }, { id: "asc" }],
          skip: liteSkip,
          take: liteLimit,
        }),
        prisma.product.count({ where: liteWhere }),
      ]);
      return NextResponse.json({
        products: liteProducts,
        pagination: {
          page,
          limit: liteLimit,
          total,
          totalPages: Math.ceil(total / liteLimit),
        },
      });
    }
    const search = searchParams.get("search") || "";
    const category = searchParams.get("category") || "";
    const stockStatus = searchParams.get("stockStatus") || "";
    const pricingFilter = parseInventoryPricingFilter(
      searchParams.get("pricing"),
      canViewCost
    );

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
    if (branchScope.mode === "branch") {
      where.branchStocks = {
        some: { branchId: branchScope.branchId, isVisible: true },
      };
    } else {
      where.branchStocks = {
        some: {
          isVisible: true,
          branch: { organizationId: orgId, isActive: true },
        },
      };
    }
    
    const needsRawSql = Boolean(stockStatus) || Boolean(pricingFilter);

    let products: any[];
    let total: number;

    if (needsRawSql) {
      const conditions: Prisma.Sql[] = [
        Prisma.sql`p."organizationId" = ${orgId}`,
      ];
      if (stockStatus === "low_stock") {
        conditions.push(
          Prisma.sql`bp.stock > 0 AND bp.stock <= bp."minStock"`
        );
      } else if (stockStatus === "in_stock") {
        conditions.push(Prisma.sql`bp.stock > bp."minStock"`);
      } else if (stockStatus === "out_of_stock") {
        conditions.push(Prisma.sql`bp.stock = 0`);
      }

      if (search) {
        const searchPattern = `%${search}%`;
        conditions.push(
          Prisma.sql`(LOWER(p.name) LIKE LOWER(${searchPattern}) OR LOWER(p.sku) LIKE LOWER(${searchPattern}) OR LOWER(p.description) LIKE LOWER(${searchPattern}))`
        );
      }
      if (category) {
        conditions.push(
          Prisma.sql`(p.category = ${category} OR cat.name = ${category})`
        );
      }
      if (pricingFilter) {
        conditions.push(inventoryPricingSql(pricingFilter));
      }

      const branchJoin = isConsolidated
        ? consolidatedBranchProductJoinSql(orgId)
        : singleBranchProductJoinSql(branchId!);
      const priceExpr = branchProductPriceSelectSql(isConsolidated);

      const whereClause = Prisma.join(conditions, " AND ");
      const countResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::int as count
        FROM "Product" p
        ${branchJoin}
        LEFT JOIN "Category" cat ON p."categoryId" = cat.id
        WHERE ${whereClause}
      `;
      total = Number(countResult[0]?.count || 0);
      const rawProducts = await prisma.$queryRaw<Array<any>>`
        SELECT p.*,
               bp.stock as stock,
               bp."minStock" as "minStock",
               ${priceExpr} as price,
               b.id as "brandId",
               b.name as "brandName",
               cat.name as "categoryRelName"
        FROM "Product" p
        ${branchJoin}
        LEFT JOIN "Brand" b ON p."brandId" = b.id
        LEFT JOIN "Category" cat ON p."categoryId" = cat.id
        WHERE ${whereClause}
        ORDER BY p."createdAt" DESC
        LIMIT ${limit} OFFSET ${skip}
      `;
      products = rawProducts.map(mapRawInventoryRow);
    } else {
      const rows = await prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          brand: {
            select: {
              id: true,
              name: true,
            },
          },
          ...productCategoryInclude,
        },
      });
      products = rows.map((product) => withLiveProductCategory(product));
      total = await prisma.product.count({ where });
    }

    const branchProducts = await applyInventoryBranchMerge(
      branchScope,
      orgId,
      products as Parameters<typeof applyInventoryBranchMerge>[2]
    );

    return NextResponse.json({
      products: redactProductsCosts(
        branchProducts as Record<string, unknown>[],
        canViewCost
      ),
      branchScope,
      branchId: branchId ?? "all",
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
    console.error("Error fetching inventory:", error);
    return NextResponse.json(
      { error: "Failed to fetch inventory" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_INVENTORY)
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
    await requireLimit(orgId, "products");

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

    const normalizedVariations = normalizeVariationsForStorage(
      canEditCost ? variations : stripCostsFromVariationsInput(variations)
    );

    if (!name || !String(name).trim()) {
      return NextResponse.json(
        { error: "Product name is required" },
        { status: 400 }
      );
    }
    if (!sku || !String(sku).trim()) {
      return NextResponse.json(
        { error: "SKU is required" },
        { status: 400 }
      );
    }
    if (!categoryId) {
      return NextResponse.json(
        { error: "Category is required" },
        { status: 400 }
      );
    }
    if (normalizedVariations.length === 0) {
      return NextResponse.json(
        {
          error:
            "At least one valid variation is required (name, base units, and price).",
        },
        { status: 400 }
      );
    }

    const derivedBaseUnit = deriveBaseUnitFromVariations(normalizedVariations);

    // Get category name from categoryId
    const category = await prisma.category.findFirst({ where: { id: categoryId, organizationId: orgId },
    });

    if (!category) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 400 }
      );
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

      if (brand.categoryId && brand.categoryId !== categoryId) {
        return NextResponse.json(
          { error: "This brand is tied to a different category" },
          { status: 400 }
        );
      }
    }

    // Check if SKU already exists
    const existingProduct = await prisma.product.findFirst({ where: { organizationId: orgId, sku } });

    if (existingProduct) {
      return NextResponse.json(
        { error: "SKU already exists" },
        { status: 400 }
      );
    }

    const primaryPrice = derivePrimaryPriceFromVariations(normalizedVariations);

    const initialStock = parseInt(stock || "0", 10) || 0;
    const initialMinStock = parseInt(minStock || "0", 10) || 0;

    const product = await prisma.product.create({
      data: {
        organizationId: orgId,
        name,
        description: description || null,
        sku,
        category: category.name,
        categoryId: category.id,
        brandId: brandId || null,
        price: parseFloat(String(price ?? primaryPrice)),
        cost: canEditCost && cost ? parseFloat(String(cost)) : null,
        baseUnit: derivedBaseUnit,
        variations: normalizedVariations as unknown as Prisma.InputJsonValue,
        imageUrl: imageUrl || null,
        stock: initialStock,
        minStock: initialMinStock,
        unit: derivedBaseUnit,
      },
    });

    await createBranchProductRowsForProduct(
      orgId,
      product.id,
      initialStock,
      initialMinStock,
      branchId
    );

    // Log audit
    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.productCreated(
      ctx.userId,
      product.id,
      product.name,
      metadata
    );

    return NextResponse.json(
      (canViewCost
        ? product
        : redactProductCostFields({
            ...(product as unknown as Record<string, unknown>),
          })) as typeof product,
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creating product:", error);
    const message = inventoryCreateErrorMessage(error);
    const status =
      error instanceof Error &&
      (message.toLowerCase().includes("plan limit") ||
        message.toLowerCase().includes("not available on your plan"))
        ? 403
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

