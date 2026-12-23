import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { auditLogger, buildAuditMetadata, tenantAuditContext } from "@/lib/audit";
import {
  AccountDeletionError,
  assertDeleteConfirmation,
  deleteTenantUserAccount,
  verifyUserPassword,
} from "@/lib/account-deletion";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    const body = await request.json();
    const { password, confirmation } = body ?? {};

    assertDeleteConfirmation(confirmation);
    const user = await verifyUserPassword(ctx.userId, password);

    const metadata = await buildAuditMetadata(request, tenantAuditContext(ctx));
    await auditLogger.userDeleted(
      ctx.userId,
      user.id,
      user.name,
      metadata
    );

    await deleteTenantUserAccount(
      ctx.userId,
      ctx.organizationId,
      ctx.userRole ?? (ctx.session.user.role as Role)
    );

    return NextResponse.json({
      success: true,
      message: "Your account has been deleted. You will be signed out.",
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof AccountDeletionError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("Error deleting account:", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}
