import { NextRequest, NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  listAccessibleBranches,
  userCanManageBranches,
  userSeesAllBranches,
} from "@/lib/branch";
import { parsePageLimit } from "@/lib/api-pagination";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    const orgId = ctx.organizationId;

    const manageable = userCanManageBranches(ctx.userPermissions);
    const { page, limit, skip } = parsePageLimit(request.nextUrl.searchParams);

    const search = request.nextUrl.searchParams.get("search") || "";
    const status = request.nextUrl.searchParams.get("status") || "all";

    const where: any = { organizationId: orgId };

    if (search) {
      where.name = { contains: search, mode: "insensitive" };
    }

    if (status === "active") {
      where.isActive = true;
    } else if (status === "inactive") {
      where.isActive = false;
    }

    const [branches, total] = await Promise.all([
      prisma.branch.findMany({
        where,
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          code: true,
          address: true,
          isDefault: true,
          isActive: true,
          createdAt: true,
          _count: {
            select: {
              sales: true,
              expenses: true,
              products: true,
            },
          },
        },
      }),
      prisma.branch.count({ where }),
    ]);

    return NextResponse.json({
      branches,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      canManageBranches: manageable,
      canViewConsolidated: userSeesAllBranches(
        ctx.userRole,
        ctx.userPermissions
      ),
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error listing branches:", error);
    return NextResponse.json({ error: "Failed to load branches" }, { status: 500 });
  }
}
