import { cookies } from "next/headers";
import type { Session } from "next-auth";
import { ACTIVE_BRANCH_COOKIE, resolveOperationalBranchId } from "./branch";

export async function getPreferredBranchIdFromCookies(): Promise<string | null> {
  const store = await cookies();
  return store.get(ACTIVE_BRANCH_COOKIE)?.value ?? null;
}

export async function resolveDashboardBranchId(
  session: Session
): Promise<string> {
  if (!session.user.organizationId) {
    throw new Error("No organization on session");
  }
  const preferred = await getPreferredBranchIdFromCookies();
  const operationalPreferred =
    preferred === "all" ? null : preferred;
  return resolveOperationalBranchId({
    organizationId: session.user.organizationId,
    userId: session.user.id,
    role: session.user.role,
    permissions: session.user.permissions,
    preferredBranchId: operationalPreferred,
  });
}