import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { auditLogger, getRequestMetadata } from "@/lib/audit";
import { sendUserVerificationEmail } from "@/lib/email-verification";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const ctx = await requireTenantSession();

    const user = await prisma.user.findFirst({
      where: { id: ctx.userId, organizationId: ctx.organizationId },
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
    const { name, email } = body;

    const normalizedEmail = email?.toLowerCase().trim();

    if (normalizedEmail && normalizedEmail !== ctx.session.user.email) {
      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (existingUser) {
        return NextResponse.json(
          { error: "Email already exists" },
          { status: 400 }
        );
      }
    }

    const oldUser = await prisma.user.findFirst({
      where: { id: ctx.userId, organizationId: ctx.organizationId },
      select: { name: true, email: true },
    });

    const emailChanged =
      Boolean(normalizedEmail) && normalizedEmail !== oldUser?.email;

    const updatedUser = await prisma.user.update({
      where: { id: ctx.userId },
      data: {
        ...(name && { name }),
        ...(normalizedEmail && { email: normalizedEmail }),
        ...(emailChanged && {
          emailVerifiedAt: null,
          emailVerificationToken: null,
          emailVerificationExpires: null,
        }),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        permissions: true,
        updatedAt: true,
      },
    });

    const metadata = getRequestMetadata(request);
    const changes: Record<string, any> = {};
    if (oldUser) {
      if (name && name !== oldUser.name) changes.name = { from: oldUser.name, to: name };
      if (email && email !== oldUser.email) changes.email = { from: oldUser.email, to: normalizedEmail };
    }
    await auditLogger.profileUpdated(ctx.userId, changes, metadata);

    if (emailChanged) {
      try {
        await sendUserVerificationEmail({
          userId: updatedUser.id,
          email: updatedUser.email,
          name: updatedUser.name,
        });
      } catch (mailError) {
        console.error("Failed to send verification after email change:", mailError);
      }
    }

    return NextResponse.json({
      ...updatedUser,
      emailVerificationRequired: emailChanged,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating profile:", error);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
