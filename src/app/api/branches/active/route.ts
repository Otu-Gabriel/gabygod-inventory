import { NextRequest, NextResponse } from "next/server";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  ACTIVE_BRANCH_COOKIE,
  listAccessibleBranches,
  setUserActiveBranch,
  userSeesAllBranches,
} from "@/lib/branch";
import { getActiveBranchCookieOptions } from "@/lib/branch-cookie";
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
    const cookieIsValid =
      (cookieBranch === "all" && canViewConsolidated) ||
      Boolean(
        cookieBranch &&
          cookieBranch !== "all" &&
          branches.some((b) => b.id === cookieBranch)
      );

    let active: string | null = null;
    if (cookieIsValid && cookieBranch) {
      active = cookieBranch === "all" ? "all" : cookieBranch;
    } else {
      active = branches[0]?.id ?? null;
    }

    const response = NextResponse.json({
      branches,
      activeBranchId: active,
      canViewConsolidated,
    });

    const staleCookie = Boolean(cookieBranch) && !cookieIsValid;
    if (staleCookie && active && active !== "all") {
      response.cookies.set(ACTIVE_BRANCH_COOKIE, active, getActiveBranchCookieOptions());
    }

    return response;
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
    response.cookies.set(
      ACTIVE_BRANCH_COOKIE,
      branchId,
      getActiveBranchCookieOptions()
    );
    return response;
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to switch branch" }, { status: 500 });
  }
}