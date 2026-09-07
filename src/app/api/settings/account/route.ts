import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { getTenantAccountDeletionEligibility } from "@/lib/account-deletion";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await requireTenantSession();
    const eligibility = await getTenantAccountDeletionEligibility(
      ctx.userId,
      ctx.organizationId,
      ctx.userRole ?? (ctx.session.user.role as Role)
    );

    return NextResponse.json(eligibility);
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Failed to load account deletion options" },
      { status: 500 }
    );
  }
}
