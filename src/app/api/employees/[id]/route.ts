import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { canViewEmployeeCompensation, hasPermission } from "@/lib/auth";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_EMPLOYEES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const employee = await prisma.employee.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!employee) {
      return NextResponse.json(
        { error: "Employee not found" },
        { status: 404 }
      );
    }

    if (
      !canViewEmployeeCompensation(
        ctx.session.user.permissions,
        ctx.userRole
      )
    ) {
      const { salary: _salary, ...rest } = employee;
      return NextResponse.json(rest);
    }

    return NextResponse.json(employee);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching employee:", error);
    return NextResponse.json(
      { error: "Failed to fetch employee" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.EDIT_EMPLOYEES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }


    const orgId = ctx.organizationId;
    const body = await request.json();
    const {
      name,
      email,
      phone,
      position,
      department,
      salary,
      status,
      address,
    } = body;

    // Check if email is being changed and if it already exists
    if (email) {
      const existingEmployee = await prisma.employee.findFirst({ where: { organizationId: orgId, email } });

      if (existingEmployee && existingEmployee.id !== id) {
        return NextResponse.json(
          { error: "Email already exists" },
          { status: 400 }
        );
      }
    }

    // Get old employee data for audit
    const oldEmployee = await prisma.employee.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!oldEmployee) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    const employee = await prisma.employee.update({ where: { id: id, organizationId: orgId },
      data: {
        ...(name && { name }),
        ...(email && { email }),
        ...(phone !== undefined && { phone }),
        ...(position && { position }),
        ...(department !== undefined && { department }),
        ...(salary !== undefined && {
          salary: salary ? parseFloat(salary) : null,
        }),
        ...(status && { status }),
        ...(address !== undefined && { address }),
        updatedById: ctx.userId,
      },
    });

    // Log audit
    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    const changes: Record<string, any> = {};
    if (oldEmployee) {
      if (name && name !== oldEmployee.name) changes.name = { from: oldEmployee.name, to: name };
      if (status && status !== oldEmployee.status) changes.status = { from: oldEmployee.status, to: status };
      if (position && position !== oldEmployee.position) changes.position = { from: oldEmployee.position, to: position };
    }
    await auditLogger.employeeUpdated(
      ctx.userId,
      employee.id,
      employee.name,
      changes,
      metadata
    );

    return NextResponse.json(employee);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating employee:", error);
    return NextResponse.json(
      { error: "Failed to update employee" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.DELETE_EMPLOYEES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    // Get employee data before deletion for audit
    const employee = await prisma.employee.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!employee) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    await prisma.employee.delete({ where: { id: id },
    });

    // Log audit
    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.employeeDeleted(
      ctx.userId,
      employee.id,
      employee.name,
      metadata
    );

    return NextResponse.json({ message: "Employee deleted successfully" });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting employee:", error);
    return NextResponse.json(
      { error: "Failed to delete employee" },
      { status: 500 }
    );
  }
}

