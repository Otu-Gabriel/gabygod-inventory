import { NextRequest, NextResponse } from "next/server";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  ACTIVE_BRANCH_COOKIE,
  assertUserCanAccessBranch,
  listAccessibleBranches,
  userSeesAllBranches,
} from "@/lib/branch";
import { getActiveBranchCookieOptions } from "@/lib/branch-cookie";
import {
  getCachedBranches,
  CACHE_TAGS,
} from "@/lib/cache";
import { revalidateTag } from "next/cache";
import { Permission } from "@prisma/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
    const orgId = ctx.organizationId;

    // Cached branch list — no per-request backfill on the read path.
    const branches = await getCachedBranches(
      orgId,
      ctx.userId,
      ctx.userRole,
      ctx.userPermissions,
      Boolean(
        ctx.userPermissions.includes(Permission.FULL_ACCESS) ||
          ctx.userPermissions.includes(Permission.MANAGE_BRANCHES)
      )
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
      await assertUserCanAccessBranch(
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

    // Invalidate cached branches so the next read reflects the switch.
    revalidateTag(CACHE_TAGS.ORG_BRANCHES);

    return response;
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to switch branch" }, { status: 500 });
  }
}
