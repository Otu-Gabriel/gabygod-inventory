"use server";

import { cookies } from "next/headers";
import { revalidateTag } from "next/cache";
import { requireTenantSession } from "@/lib/tenant";
import {
  ACTIVE_BRANCH_COOKIE,
  assertUserCanAccessBranch,
  userSeesAllBranches,
} from "@/lib/branch";
import { getActiveBranchCookieOptions } from "@/lib/branch-cookie";
import { CACHE_TAGS } from "@/lib/cache";

export async function switchBranch(branchId: string) {
  const ctx = await requireTenantSession();

  const canViewConsolidated = userSeesAllBranches(
    ctx.userRole,
    ctx.userPermissions
  );

  if (branchId === "all") {
    if (!canViewConsolidated) {
      throw new Error("Consolidated view requires access to all branches");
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

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BRANCH_COOKIE, branchId, getActiveBranchCookieOptions());

  revalidateTag(CACHE_TAGS.ORG_BRANCHES);

  return { success: true, activeBranchId: branchId };
}
