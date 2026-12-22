import { NextRequest, NextResponse } from "next/server";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  ACTIVE_BRANCH_COOKIE,
  listAccessibleBranches,
  setUserActiveBranch,
  userSeesAllBranches,
} from "@/lib/branch";
import { ensureOrganizationBranches } from "@/lib/branch-bootstrap";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    await ensureOrganizationBranches(ctx.organizationId);
    const branches = await listAccessibleBranches(
      ctx.organizationId,
      ctx.userId,
      ctx.userRole,
      ctx.userPermissions
    );
    const canViewConsolidated = userSeesAllBranches(
      ctx.userRole,
      ctx.userPermissions
    );
    const cookieBranch = request.cookies.get(ACTIVE_BRANCH_COOKIE)?.value;
    let active: string | null = null;
    if (cookieBranch === "all" && canViewConsolidated) {
      active = "all";
    } else if (
      cookieBranch &&
      branches.some((b) => b.id === cookieBranch)
    ) {
      active = cookieBranch;
    } else {
      active = branches[0]?.id ?? null;
    }

    return NextResponse.json({
      branches,
      activeBranchId: active,
      canViewConsolidated,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to load branch" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    const body = await request.json();
    const branchId = String(body.branchId ?? "").trim();

    if (!branchId) {
      return NextResponse.json({ error: "branchId is required" }, { status: 400 });
    }

    const canViewConsolidated = userSeesAllBranches(
      ctx.userRole,
      ctx.userPermissions
    );

    if (branchId === "all") {
      if (!canViewConsolidated) {
        return NextResponse.json(
          { error: "Consolidated view requires access to all branches" },
          { status: 403 }
        );
      }
    } else {
      await setUserActiveBranch(
        ctx.organizationId,
        ctx.userId,
        ctx.userRole,
        ctx.userPermissions,
        branchId
      );
    }

    const response = NextResponse.json({ activeBranchId: branchId, ok: true });
    response.cookies.set(ACTIVE_BRANCH_COOKIE, branchId, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to switch branch" }, { status: 500 });
  }
}