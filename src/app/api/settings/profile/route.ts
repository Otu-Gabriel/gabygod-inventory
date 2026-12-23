import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import {
  cancelPendingEmailChange,
  normalizeEmailAddress,
  requestPendingEmailChange,
  resendPendingEmailChangeVerification,
} from "@/lib/email-change";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireTenantSession();

    const user = await prisma.user.findFirst({
      where: { id: ctx.userId, organizationId: ctx.organizationId },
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

    const salesCount = user._count.sales;
    const totalSalesRevenue = await prisma.sale.aggregate({
      where: { userId: user.id, organizationId: ctx.organizationId },
      _sum: {
        totalAmount: true,
      },
    });

    return NextResponse.json({
      ...user,
      statistics: {
        salesCount,
        totalRevenue: totalSalesRevenue._sum.totalAmount || 0,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching profile:", error);
    return NextResponse.json(
      { error: "Failed to fetch profile" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    const body = await request.json();
    const { name, email: requestedEmail, cancelEmailChange, resendEmailChange } =
      body;

    const oldUser = await prisma.user.findFirst({
      where: { id: ctx.userId, organizationId: ctx.organizationId },
      select: { name: true, email: true, pendingEmail: true },
    });

    if (!oldUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (cancelEmailChange) {
      await cancelPendingEmailChange(ctx.userId);
      return NextResponse.json({
        id: ctx.userId,
        name: oldUser.name,
        email: oldUser.email,
        pendingEmail: null,
        emailChangeCancelled: true,
      });
    }

    if (resendEmailChange) {
      if (!oldUser.pendingEmail) {
        return NextResponse.json(
          { error: "No pending email change to resend" },
          { status: 400 }
        );
      }

      const result = await resendPendingEmailChangeVerification({
        userId: ctx.userId,
        name: oldUser.name,
        pendingEmail: oldUser.pendingEmail,
      });

      return NextResponse.json({
        id: ctx.userId,
        name: oldUser.name,
        email: oldUser.email,
        pendingEmail: oldUser.pendingEmail,
        emailChangePending: true,
        confirmationSent: result.sent,
      });
    }

    const normalizedRequested = requestedEmail
      ? normalizeEmailAddress(requestedEmail)
      : null;
    const nameChanged = Boolean(name) && name !== oldUser.name;
    const emailChangeRequested =
      Boolean(normalizedRequested) &&
      normalizedRequested !== oldUser.email &&
      normalizedRequested !== oldUser.pendingEmail;

    if (!nameChanged && !emailChangeRequested) {
      if (
        normalizedRequested &&
        normalizedRequested === oldUser.pendingEmail
      ) {
        const result = await resendPendingEmailChangeVerification({
          userId: ctx.userId,
          name: name ?? oldUser.name,
          pendingEmail: oldUser.pendingEmail,
        });

        return NextResponse.json({
          id: ctx.userId,
          name: oldUser.name,
          email: oldUser.email,
          pendingEmail: oldUser.pendingEmail,
          emailChangePending: true,
          confirmationSent: result.sent,
          confirmationResent: true,
        });
      }

      return NextResponse.json({
        id: ctx.userId,
        name: oldUser.name,
        email: oldUser.email,
        pendingEmail: oldUser.pendingEmail,
        unchanged: true,
      });
    }

    let pendingEmail = oldUser.pendingEmail;
    let emailChangePending = false;
    let confirmationSent = false;

    if (emailChangeRequested && normalizedRequested) {
      const change = await requestPendingEmailChange({
        userId: ctx.userId,
        newEmail: normalizedRequested,
        name: name ?? oldUser.name,
        currentEmail: oldUser.email,
      });
      pendingEmail = change.pendingEmail;
      emailChangePending = true;
      confirmationSent = change.sent;
    }

    const updatedUser = await prisma.user.update({
      where: { id: ctx.userId },
      data: {
        ...(nameChanged ? { name } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        pendingEmail: true,
        role: true,
        permissions: true,
        updatedAt: true,
      },
    });

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    const changes: Record<string, { from: string; to: string }> = {};
    if (nameChanged && oldUser.name !== name) {
      changes.name = { from: oldUser.name, to: name };
    }
    if (emailChangeRequested && pendingEmail) {
      changes.pendingEmail = { from: oldUser.email, to: pendingEmail };
    }
    if (Object.keys(changes).length > 0) {
      await auditLogger.profileUpdated(ctx.userId, changes, metadata);
    }

    return NextResponse.json({
      ...updatedUser,
      pendingEmail,
      emailChangePending,
      confirmationSent,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message =
      error instanceof Error ? error.message : "Failed to update profile";
    console.error("Error updating profile:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
