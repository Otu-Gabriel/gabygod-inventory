import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { parsePageLimit } from "@/lib/api-pagination";
import { resolveBranchScope } from "@/lib/branch";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_CUSTOMERS)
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
    const reportBranchId =
      branchScope.mode === "branch" ? branchScope.branchId : null;

    const searchParams = request.nextUrl.searchParams;
    const { page, limit, skip } = parsePageLimit(searchParams);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";

    const where: any = { organizationId: ctx.organizationId };
    if (reportBranchId) {
      where.sales = { some: { branchId: reportBranchId } };
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ];
    }
    if (status) {
      where.status = status;
    }

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: { sales: true },
          },
        },
      }),
      prisma.customer.count({ where }),
    ]);

    const customerIds = customers.map((customer) => customer.id);
    const saleStats =
      customerIds.length > 0
        ? await prisma.sale.groupBy({
            by: ["customerId"],
            where: {
              organizationId: orgId,
              customerId: { in: customerIds },
              ...(reportBranchId ? { branchId: reportBranchId } : {}),
            },
            _count: { id: true },
            _sum: { totalAmount: true },
            _max: { saleDate: true },
          })
        : [];
    const statsByCustomerId = new Map(
      saleStats
        .filter((row) => row.customerId)
        .map((row) => [row.customerId as string, row])
    );

    const customersWithStats = customers.map((customer) => {
      const stats = statsByCustomerId.get(customer.id);
      return {
        ...customer,
        statistics: {
          totalSales: stats?._count.id ?? 0,
          totalSpent: stats?._sum.totalAmount ?? 0,
          lastPurchaseDate: stats?._max.saleDate ?? null,
        },
      };
    });

    return NextResponse.json({
      customers: customersWithStats,
      branchScope,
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
    console.error("Error fetching customers:", error);
    return NextResponse.json(
      { error: "Failed to fetch customers" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_CUSTOMERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const body = await request.json();
    const {
      name,
      email,
      phone,
      address,
      city,
      state,
      country,
      postalCode,
      notes,
      tags,
      status = "active",
    } = body;

    if (!name) {
      return NextResponse.json(
        { error: "Customer name is required" },
        { status: 400 }
      );
    }

    if (email || phone) {
      const existing = await prisma.customer.findFirst({
        where: {
          organizationId: ctx.organizationId,
          OR: [
            ...(email ? [{ email }] : []),
            ...(phone ? [{ phone }] : []),
          ],
        },
      });

      if (existing) {
        return NextResponse.json(
          { error: "Customer with this email or phone already exists" },
          { status: 400 }
        );
      }
    }

    const customer = await prisma.customer.create({
      data: {
        organizationId: orgId,
        name,
        email: email || null,
        phone: phone || null,
        address: address || null,
        city: city || null,
        state: state || null,
        country: country || null,
        postalCode: postalCode || null,
        notes: notes || null,
        tags: tags || [],
        status,
      },
    });

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.customerCreated(
      ctx.userId,
      customer.id,
      customer.name,
      metadata
    );

    return NextResponse.json(customer, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creating customer:", error);
    return NextResponse.json(
      { error: "Failed to create customer" },
      { status: 500 }
    );
  }
}
