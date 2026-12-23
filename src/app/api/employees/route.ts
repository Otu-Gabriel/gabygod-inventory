import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { canViewEmployeeCompensation, hasPermission } from "@/lib/auth";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { requireLimit } from "@/lib/entitlements";
import { parsePageLimit } from "@/lib/api-pagination";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_EMPLOYEES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const searchParams = request.nextUrl.searchParams;
    const { page, limit, skip } = parsePageLimit(searchParams);
    const search = searchParams.get("search") || "";

    const where: any = { organizationId: ctx.organizationId };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { position: { contains: search, mode: "insensitive" } },
      ];
    }

    const [employees, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      prisma.employee.count({ where }),
    ]);

    const canViewSalary = canViewEmployeeCompensation(
      ctx.session.user.permissions,
      ctx.userRole
    );

    return NextResponse.json({
      employees: canViewSalary
        ? employees
        : employees.map(({ salary: _salary, ...rest }) => rest),
      canViewSalary,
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
    console.error("Error fetching employees:", error);
    return NextResponse.json(
      { error: "Failed to fetch employees" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.CREATE_EMPLOYEES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await requireLimit(ctx.organizationId, "employees");

    const orgId = ctx.organizationId;

    const body = await request.json();
    const { name, email, phone, position, department, salary, address } = body;

    if (!name || !email || !position) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const existingEmployee = await prisma.employee.findFirst({
      where: { organizationId: ctx.organizationId, email },
    });

    if (existingEmployee) {
      return NextResponse.json(
        { error: "Email already exists" },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.create({
      data: {
        organizationId: orgId,
        name,
        email,
        phone,
        position,
        department,
        salary: salary ? parseFloat(salary) : null,
        address,
        createdById: ctx.userId,
      },
    });

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.employeeCreated(
      ctx.userId,
      employee.id,
      employee.name,
      metadata
    );

    return NextResponse.json(employee, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && error.message.includes("limit")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Error creating employee:", error);
    return NextResponse.json(
      { error: "Failed to create employee" },
      { status: 500 }
    );
  }
}
