import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/tenant";
import { prisma } from "@/lib/prisma";
import { auditLogger, getRequestMetadata } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await requirePlatformAdmin();

    const user = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        userKind: true,
        platformPermissions: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(user);
  } catch (error) {
    const status =
      error instanceof Error && "status" in error
        ? (error as { status: number }).status
        : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const ctx = await requirePlatformAdmin();
    const body = await request.json();
    const { name, email } = body;

    if (email && email !== ctx.session.user.email) {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        return NextResponse.json(
          { error: "Email already exists" },
          { status: 400 }
        );
      }
    }

    const oldUser = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { name: true, email: true },
    });

    const updated = await prisma.user.update({
      where: { id: ctx.userId },
      data: {
        ...(name && { name }),
        ...(email && { email }),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        userKind: true,
        platformPermissions: true,
        updatedAt: true,
      },
    });

    const metadata = getRequestMetadata(request);
    const changes: Record<string, { from: string; to: string }> = {};
    if (oldUser) {
      if (name && name !== oldUser.name) {
        changes.name = { from: oldUser.name, to: name };
      }
      if (email && email !== oldUser.email) {
        changes.email = { from: oldUser.email, to: email };
      }
    }
    if (Object.keys(changes).length > 0) {
      await auditLogger.profileUpdated(ctx.userId, changes, metadata);
    }

    return NextResponse.json(updated);
  } catch (error) {
    const status =
      error instanceof Error && "status" in error
        ? (error as { status: number }).status
        : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}
