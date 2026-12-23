import { cache } from "react";
import { cookies } from "next/headers";
import type { Session } from "next-auth";
import { ACTIVE_BRANCH_COOKIE, resolveBranchScope } from "./branch";
import {
  branchScopeToActiveId,
  type BranchScope,
} from "./branch-scope";

export type { BranchScope } from "./branch-scope";
export { branchScopeToActiveId };

export async function getPreferredBranchIdFromCookies(): Promise<string | null> {
  const store = await cookies();
  return store.get(ACTIVE_BRANCH_COOKIE)?.value ?? null;
}

export const resolveServerBranchScope = cache(async function resolveServerBranchScope(
  session: Session
): Promise<BranchScope> {
  if (!session.user.organizationId) {
    throw new Error("No organization on session");
  }
  const preferred = await getPreferredBranchIdFromCookies();
  return resolveBranchScope({
    organizationId: session.user.organizationId,
    userId: session.user.id,
    role: session.user.role,
    permissions: session.user.permissions,
    preferredBranchId: preferred,
    allowConsolidated: true,
  });
});

/** Branch filter for dashboard/reports queries; null = all branches (consolidated). */
export async function resolveDashboardReportBranchId(
  session: Session
): Promise<string | null> {
  const scope = await resolveServerBranchScope(session);
  return scope.mode === "branch" ? scope.branchId : null;
}

/** Legacy single-branch helper when consolidated is not used. */
export async function resolveDashboardBranchId(
  session: Session
): Promise<string> {
  const id = await resolveDashboardReportBranchId(session);
  if (id) return id;
  const preferred = await getPreferredBranchIdFromCookies();
  if (preferred && preferred !== "all") return preferred;
  throw new Error("Consolidated dashboard view has no single branch id");
}