import { NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { runAutoSnapshotJob } from "@/lib/auto-snapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(
        ctx.session.user.permissions,
        Permission.MANAGE_SYSTEM_SETTINGS
      )
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await runAutoSnapshotJob({
      forceTest: true,
      organizationId: ctx.organizationId,
    });

    if ("error" in result && result.error) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }
    if ("reason" in result) {
      return NextResponse.json({ ok: false, reason: result.reason }, { status: 400 });
    }
    if ("created" in result && result.created) {
      return NextResponse.json({
        ok: true,
        snapshotId: result.snapshotId,
        snapshotKey: result.snapshotKey,
      });
    }

    return NextResponse.json({ error: "Failed to create test snapshot" }, { status: 500 });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Auto snapshot test error:", error);
    return NextResponse.json(
      { error: "Failed to run auto snapshot test" },
      { status: 500 }
    );
  }
}
