import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission, Role, UserKind } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import { validatePassword } from "@/lib/password-policy";
import { validateUserAssignment } from "@/lib/user-assignment-policy";
import {
  normalizeEmailAddress,
  requestPendingEmailChange,
} from "@/lib/email-change";
import { retireTenantUserAccount, AccountDeletionError } from "@/lib/account-deletion";
import { replaceUserBranchAccess } from "@/lib/branch";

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
        pendingEmail: true,
        role: true,
        permissions: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        branchAccess: { select: { branchId: true } },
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

    const { branchAccess, ...rest } = user;
    return NextResponse.json({
      ...rest,
      branchIds: branchAccess.map((row) => row.branchId),
    });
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

export async function POST(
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

    // Prevent users from suspending themselves
    if (ctx.userId === id) {
      return NextResponse.json(
        { error: "You cannot suspend your own account" },
        { status: 400 }
      );
    }

    const orgId = ctx.organizationId;
    const body = await request.json();
    const action = String(body.action ?? "");

    if (action === "suspend" || action === "activate") {
      const user = await prisma.user.findFirst({ where: { id: id, organizationId: orgId } });

      if (!user) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }

      if (user.role === Role.ADMIN && action === "suspend") {
        const adminCount = await prisma.user.count({
          where: {
            organizationId: orgId,
            userKind: UserKind.TENANT_USER,
            role: Role.ADMIN,
            isActive: true,
          },
        });
        if (adminCount <= 1) {
          return NextResponse.json(
            {
              error:
                "Cannot suspend the only active administrator. Assign the admin role to another user first.",
            },
            { status: 400 }
          );
        }
      }

      const updated = await prisma.user.update({
        where: { id },
        data: { isActive: action === "activate" },
      });

      return NextResponse.json({
        success: true,
        user: {
          id: updated.id,
          name: updated.name,
          email: updated.email,
          isActive: updated.isActive,
        },
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error processing user action:", error);
    return NextResponse.json({ error: "Failed to process user action" }, { status: 500 });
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
    const { name, email, password, role, permissions, branchIds } = body;

    // Check if user exists
    const existingUser = await prisma.user.findFirst({ where: { id: id, organizationId: orgId },
    });

    if (!existingUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Check if email is being changed and if it already exists
    const normalizedEmail = email ? normalizeEmailAddress(email) : null;
    const emailChangeRequested =
      Boolean(normalizedEmail) &&
      normalizedEmail !== existingUser.email &&
      normalizedEmail !== existingUser.pendingEmail;

    if (emailChangeRequested && normalizedEmail) {
      try {
        await requestPendingEmailChange({
          userId: existingUser.id,
          newEmail: normalizedEmail,
          name: name ?? existingUser.name,
          currentEmail: existingUser.email,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Invalid email address";
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    // Prepare update data
    const updateData: Record<string, unknown> = {};
    if (name) updateData.name = name;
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

    if (role !== undefined || permissions !== undefined) {
      const assignment = validateUserAssignment(
        {
          role: ctx.userRole ?? ctx.session.user.role,
          permissions: ctx.userPermissions ?? ctx.session.user.permissions,
        },
        {
          role: (role as Role | undefined) ?? existingUser.role,
          permissions:
            permissions !== undefined
              ? (permissions as Permission[])
              : existingUser.permissions,
        }
      );

      if (!assignment.ok) {
        return NextResponse.json({ error: assignment.error }, { status: 403 });
      }

      updateData.role = assignment.role;
      updateData.permissions = assignment.permissions;
    }

    const user =
      Object.keys(updateData).length > 0
        ? await prisma.user.update({
            where: { id: id },
            data: updateData,
            select: {
              id: true,
              name: true,
              email: true,
              pendingEmail: true,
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
          })
        : await prisma.user.findFirst({
            where: { id: id, organizationId: orgId },
            select: {
              id: true,
              name: true,
              email: true,
              pendingEmail: true,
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

    const effectiveRole = (updateData.role as Role | undefined) ?? existingUser.role;
    if (branchIds !== undefined) {
      if (effectiveRole === Role.ADMIN) {
        await prisma.userBranch.deleteMany({ where: { userId: id } });
      } else {
        if (!Array.isArray(branchIds) || branchIds.length === 0) {
          return NextResponse.json(
            { error: "Select at least one branch for this user" },
            { status: 400 }
          );
        }
        await replaceUserBranchAccess(ctx.organizationId, id, branchIds);
      }
    } else if (updateData.role === Role.ADMIN) {
      await prisma.userBranch.deleteMany({ where: { userId: id } });
    }

    // Log audit
    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    const changes: Record<string, any> = {};
    if (name && name !== existingUser.name) changes.name = { from: existingUser.name, to: name };
    if (emailChangeRequested && normalizedEmail) {
      changes.pendingEmail = { from: existingUser.email, to: normalizedEmail };
    }
    if (updateData.role && updateData.role !== existingUser.role) {
      changes.role = { from: existingUser.role, to: updateData.role };
    }
    if (permissions !== undefined) {
      const oldPerms = existingUser.permissions.map((p) => p.toString());
      const newPerms = user.permissions.map((p) => p.toString());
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

    return NextResponse.json({
      ...user,
      emailChangePending: emailChangeRequested,
    });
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

    if (user.role === Role.ADMIN) {
      const adminCount = await prisma.user.count({
        where: {
          organizationId: orgId,
          userKind: UserKind.TENANT_USER,
          role: Role.ADMIN,
        },
      });
      if (adminCount <= 1) {
        return NextResponse.json(
          {
            error:
              "Cannot delete the only administrator. Transfer the admin role first, or close the organization.",
          },
          { status: 400 }
        );
      }
    }

    try {
      await retireTenantUserAccount(user.id);
    } catch (error) {
      if (error instanceof AccountDeletionError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      throw error;
    }

    // Log audit
    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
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

