import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  AccountDeletionError,
  closeTenantOrganization,
  getTenantAccountDeletionEligibility,
  verifyUserPassword,
} from "@/lib/account-deletion";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireTenantSession();
    const eligibility = await getTenantAccountDeletionEligibility(
      ctx.userId,
      ctx.organizationId,
      ctx.userRole ?? (ctx.session.user.role as Role)
    );

    return NextResponse.json({
      organizationName: eligibility.organizationName,
      canCloseOrganization: eligibility.canCloseOrganization,
      closeOrganizationBlockReason: eligibility.closeOrganizationBlockReason,
      memberCount: eligibility.memberCount,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Failed to load organization closure options" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    const body = await request.json();
    const { password, confirmationName } = body ?? {};

    if (!confirmationName || typeof confirmationName !== "string") {
      return NextResponse.json(
        { error: "Organization name confirmation is required" },
        { status: 400 }
      );
    }

    await verifyUserPassword(ctx.userId, password);

    const result = await closeTenantOrganization(
      ctx.organizationId,
      ctx.userId,
      ctx.userRole ?? (ctx.session.user.role as Role),
      confirmationName
    );

    return NextResponse.json({
      success: true,
      message: `"${result.organizationName}" and all associated data have been permanently deleted.`,
      organizationName: result.organizationName,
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
    console.error("Error closing organization:", error);
    return NextResponse.json(
      { error: "Failed to close organization" },
      { status: 500 }
    );
  }
}
