import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission, Role, UserKind } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import { validatePassword } from "@/lib/password-policy";
import { validateUserAssignment } from "@/lib/user-assignment-policy";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import { sendUserVerificationEmail } from "@/lib/email-verification";
import { replaceUserBranchAccess } from "@/lib/branch";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.MANAGE_USERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const searchParams = request.nextUrl.searchParams;
    if (searchParams.get("summary") === "true") {
      const tenantWhere = {
        organizationId: ctx.organizationId,
        userKind: UserKind.TENANT_USER,
      };
      const [total, byRole, withFullAccess] = await Promise.all([
        prisma.user.count({ where: tenantWhere }),
        prisma.user.groupBy({
          by: ["role"],
          where: tenantWhere,
          _count: { _all: true },
        }),
        prisma.user.count({
          where: {
            ...tenantWhere,
            permissions: { has: Permission.FULL_ACCESS },
          },
        }),
      ]);
      const roleCounts = Object.fromEntries(
        byRole.map((row) => [row.role, row._count._all])
      );
      return NextResponse.json({
        statistics: {
          total,
          byRole: {
            admin: roleCounts.ADMIN ?? 0,
            manager: roleCounts.MANAGER ?? 0,
            employee: roleCounts.EMPLOYEE ?? 0,
          },
          withFullAccess,
          activeUsers: total,
        },
      });
    }

    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "10");
    const skip = (page - 1) * limit;
    const search = searchParams.get("search") || "";
    const role = searchParams.get("role") || "";

    const where: any = {
      organizationId: ctx.organizationId,
      userKind: UserKind.TENANT_USER,
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" as any } },
        { email: { contains: search, mode: "insensitive" as any } },
      ];
    }

    if (role) {
      where.role = role;
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          permissions: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              sales: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json({
      users,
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
    console.error("Error fetching users:", error);
    return NextResponse.json(
      { error: "Failed to fetch users" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.MANAGE_USERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await requireLimit(ctx.organizationId, "users");

    const body = await request.json();
    const { name, email, password, role, permissions, branchIds } = body;

    if (!name || !email || !password || !role) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.isValid) {
      return NextResponse.json(
        { 
          error: "Password does not meet requirements",
          details: passwordValidation.errors
        },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "User with this email already exists" },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const assignment = validateUserAssignment(
      {
        role: ctx.userRole ?? ctx.session.user.role,
        permissions: ctx.userPermissions ?? ctx.session.user.permissions,
      },
      { role: role as Role, permissions: permissions as Permission[] }
    );

    if (!assignment.ok) {
      return NextResponse.json({ error: assignment.error }, { status: 403 });
    }

    if (assignment.role !== Role.ADMIN) {
      if (!Array.isArray(branchIds) || branchIds.length === 0) {
        return NextResponse.json(
          { error: "Select at least one branch for this user" },
          { status: 400 }
        );
      }
    }

    const user = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        password: hashedPassword,
        role: assignment.role,
        permissions: assignment.permissions,
        organizationId: ctx.organizationId,
        userKind: UserKind.TENANT_USER,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        permissions: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            sales: true,
          },
        },
      },
    });

    if (assignment.role !== Role.ADMIN && Array.isArray(branchIds)) {
      await replaceUserBranchAccess(ctx.organizationId, user.id, branchIds);
    }

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.userCreated(
      ctx.userId,
      user.id,
      user.name,
      metadata
    );

    try {
      await sendUserVerificationEmail({
        userId: user.id,
        email: user.email,
        name: user.name,
      });
    } catch (mailError) {
      console.error("Failed to send verification email for new user:", mailError);
    }

    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && error.message.includes("limit")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Error creating user:", error);
    return NextResponse.json(
      { error: "Failed to create user" },
      { status: 500 }
    );
  }
}
