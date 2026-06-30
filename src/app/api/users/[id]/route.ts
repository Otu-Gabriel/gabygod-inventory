import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission, Role } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { auditLogger, getRequestMetadata } from "@/lib/audit";
import { validatePassword } from "@/lib/password-policy";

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
      !hasPermission(ctx.session.user.permissions, Permission.MANAGE_USERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const user = await prisma.user.findFirst({ where: { id: id, organizationId: orgId },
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

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(user);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching user:", error);
    return NextResponse.json(
      { error: "Failed to fetch user" },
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
      !hasPermission(ctx.session.user.permissions, Permission.MANAGE_USERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }


    const orgId = ctx.organizationId;
    // Prevent users from modifying themselves (optional security measure)
    if (ctx.userId === id) {
      return NextResponse.json(
        { error: "You cannot modify your own account from this page" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { name, email, password, role, permissions } = body;

    // Check if user exists
    const existingUser = await prisma.user.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!existingUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Check if email is being changed and if it already exists
    if (email && email !== existingUser.email) {
      const emailExists = await prisma.user.findUnique({
        where: { email },
      });

      if (emailExists) {
        return NextResponse.json(
          { error: "User with this email already exists" },
          { status: 400 }
        );
      }
    }

    // Prepare update data
    const updateData: any = {};
    if (name) updateData.name = name;
    if (email) updateData.email = email;
    if (role) updateData.role = role as Role;
    if (permissions !== undefined) updateData.permissions = permissions as Permission[];
    if (password) {
      // Validate password policy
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
      updateData.password = await bcrypt.hash(password, 10);
    }

    const user = await prisma.user.update({ where: { id: id },
      data: updateData,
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

    // Log audit
    const metadata = getRequestMetadata(request);
    const changes: Record<string, any> = {};
    if (name && name !== existingUser.name) changes.name = { from: existingUser.name, to: name };
    if (email && email !== existingUser.email) changes.email = { from: existingUser.email, to: email };
    if (role && role !== existingUser.role) changes.role = { from: existingUser.role, to: role };
    if (permissions !== undefined) {
      const oldPerms = existingUser.permissions.map((p) => p.toString());
      const newPerms = (permissions as Permission[]).map((p) => p.toString());
      if (JSON.stringify(oldPerms.sort()) !== JSON.stringify(newPerms.sort())) {
        await auditLogger.permissionChanged(
          ctx.userId,
          id,
          user.name,
          oldPerms,
          newPerms,
          metadata
        );
      }
    }
    if (Object.keys(changes).length > 0) {
      await auditLogger.userUpdated(
        ctx.userId,
        user.id,
        user.name,
        changes,
        metadata
      );
    }

    return NextResponse.json(user);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating user:", error);
    return NextResponse.json(
      { error: "Failed to update user" },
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
      !hasPermission(ctx.session.user.permissions, Permission.MANAGE_USERS)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Prevent users from deleting themselves
    if (ctx.userId === id) {
      return NextResponse.json(
        { error: "You cannot delete your own account" },
        { status: 400 }
      );
    }

    const orgId = ctx.organizationId;

    const user = await prisma.user.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    await prisma.user.delete({ where: { id: id },
    });

    // Log audit
    const metadata = getRequestMetadata(request);
    await auditLogger.userDeleted(
      ctx.userId,
      user.id,
      user.name,
      metadata
    );

    return NextResponse.json({ message: "User deleted successfully" });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting user:", error);
    return NextResponse.json(
      { error: "Failed to delete user" },
      { status: 500 }
    );
  }
}

