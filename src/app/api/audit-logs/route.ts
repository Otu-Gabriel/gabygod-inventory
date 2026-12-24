import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission, AuditAction, AuditEntity, UserKind } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import { resolveBranchScope } from "@/lib/branch";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_AUDIT_LOGS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    await requireLimit(ctx.organizationId, "auditLogs");

    const searchParams = request.nextUrl.searchParams;
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "50");
    const skip = (page - 1) * limit;

    const action = searchParams.get("action") as AuditAction | null;
    const entity = searchParams.get("entity") as AuditEntity | null;
    const entityId = searchParams.get("entityId") || "";
    const userId = searchParams.get("userId") || "";
    const search = searchParams.get("search") || "";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const branchScope = await resolveBranchScope({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
      allowConsolidated: true,
    });
    const reportBranchId =
      branchScope.mode === "branch" ? branchScope.branchId : null;

    const where: any = { organizationId: ctx.organizationId };

    if (reportBranchId) {
      where.branchId = reportBranchId;
    }

    if (action) {
      where.action = action;
    }

    if (entity) {
      where.entity = entity;
    }

    if (entityId) {
      where.entityId = entityId;
    }

    if (userId) {
      where.userId = userId;
    }

    if (search) {
      where.OR = [
        { description: { contains: search, mode: "insensitive" as any } },
        { entityId: { contains: search, mode: "insensitive" as any } },
      ];
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt.gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    const includeUsers = searchParams.get("includeUsers") === "1";

    const runQuery = async (queryWhere: any) => {
      return Promise.all([
        prisma.auditLog.findMany({
          where: queryWhere,
          skip,
          take: limit,
          orderBy: { createdAt: "desc" },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
              },
            },
          },
        }),
        prisma.auditLog.count({ where: queryWhere }),
        includeUsers
          ? prisma.user.findMany({
              where: {
                organizationId: orgId,
                userKind: UserKind.TENANT_USER,
              },
              select: {
                id: true,
                name: true,
                email: true,
              },
              orderBy: { name: "asc" },
            })
          : Promise.resolve(null),
      ]);
    };

    let auditLogs, total, users;
    try {
      [auditLogs, total, users] = await runQuery(where);
    } catch (queryError: any) {
      if (queryError?.code === "P2022" && reportBranchId) {
        // branchId column doesn't exist in DB - retry without branch filter
        const fallbackWhere = { ...where };
        delete fallbackWhere.branchId;
        [auditLogs, total, users] = await runQuery(fallbackWhere);
      } else {
        throw queryError;
      }
    }

    return NextResponse.json({
      auditLogs,
      ...(users ? { users } : {}),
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
    if (error instanceof Error && error.message.includes("not available")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Error fetching audit logs:", error);
    return NextResponse.json(
      { error: "Failed to fetch audit logs" },
      { status: 500 }
    );
  }
}
