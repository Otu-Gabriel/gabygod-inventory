import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/tenant";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { auditLogger, buildAuditMetadata } from "@/lib/audit";
import { validatePassword } from "@/lib/password-policy";

export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest) {
  try {
    const ctx = await requirePlatformAdmin();
    const body = await request.json();
    const { currentPassword, newPassword } = body;

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: "Current password and new password are required" },
        { status: 400 }
      );
    }

    const passwordValidation = validatePassword(newPassword);
    if (!passwordValidation.isValid) {
      return NextResponse.json(
        {
          error: "Password does not meet requirements",
          details: passwordValidation.errors,
        },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: ctx.userId },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isPasswordValid) {
      return NextResponse.json(
        { error: "Current password is incorrect" },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: ctx.userId },
      data: { password: hashedPassword },
    });

    const metadata = await buildAuditMetadata(request);
    await auditLogger.passwordChanged(ctx.userId, metadata);

    return NextResponse.json({ message: "Password updated successfully" });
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
