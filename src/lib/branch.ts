import type { NextRequest } from "next/server";
import { Permission, Role } from "@prisma/client";
import { hasPermission } from "./permissions";
import { prisma } from "./prisma";
import { setActiveBranchCookieOnServer } from "./branch-cookie";
import { ensureOrganizationBranches } from "./branch-bootstrap";
import { TenantAccessError } from "./tenant";

type BranchRequestSource = "query" | "header" | "cookie" | null;

export const ACTIVE_BRANCH_COOKIE = "reneset-active-branch";

export function userSeesAllBranches(
  role: Role,
  permissions: Permission[]
): boolean {
  return (
    role === Role.ADMIN ||
    hasPermission(permissions, Permission.FULL_ACCESS) ||
    hasPermission(permissions, Permission.VIEW_ALL_BRANCHES)
  );
}

export function userCanManageBranches(permissions: Permission[]): boolean {
  return (
    hasPermission(permissions, Permission.FULL_ACCESS) ||
    hasPermission(permissions, Permission.MANAGE_BRANCHES)
  );
}

export async function listAccessibleBranches(
  organizationId: string,
  userId: string,
  role: Role,
  permissions: Permission[]
) {
  if (userSeesAllBranches(role, permissions)) {
    return prisma.branch.findMany({
      where: { organizationId, isActive: true },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    });
  }

  return prisma.branch.findMany({
    where: {
      organizationId,
      isActive: true,
      userAccess: { some: { userId } },
    },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
}

export async function assertUserCanAccessBranch(
  organizationId: string,
  userId: string,
  role: Role,
  permissions: Permission[],
  branchId: string
) {
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId, isActive: true },
  });
  if (!branch) {
    throw new TenantAccessError("Branch not found", 404);
  }

  if (userSeesAllBranches(role, permissions)) {
    return branch;
  }

  const link = await prisma.userBranch.findUnique({
    where: { userId_branchId: { userId, branchId } },
  });
  if (!link) {
    throw new TenantAccessError("You do not have access to this branch", 403);
  }
  return branch;
}

export type BranchScope = { mode: "branch"; branchId: string } | { mode: "all" };

export function readBranchScopeFromRequest(request?: NextRequest): {
  scope: string | null | "all";
  source: BranchRequestSource;
} {
  if (!request) return { scope: null, source: null };
  const query = request.nextUrl.searchParams.get("branchId");
  if (query) {
    return { scope: query === "all" ? "all" : query, source: "query" };
  }
  const header = request.headers.get("x-branch-id");
  if (header) {
    return { scope: header === "all" ? "all" : header, source: "header" };
  }
  const cookie = request.cookies.get(ACTIVE_BRANCH_COOKIE)?.value;
  if (cookie) {
    return { scope: cookie === "all" ? "all" : cookie, source: "cookie" };
  }
  return { scope: null, source: null };
}

export async function resolveBranchScope(options: {
  organizationId: string;
  userId: string;
  role: Role;
  permissions: Permission[];
  request?: NextRequest;
  /** Cookie / server override when no request (e.g. RSC dashboard). */
  preferredBranchId?: string | null;
  /** Reports etc. — consolidated when branchId=all */
  allowConsolidated?: boolean;
}): Promise<BranchScope> {
  let requestSource: BranchRequestSource = null;
  let requested: string | null | "all" = null;
  if (options.request) {
    const fromRequest = readBranchScopeFromRequest(options.request);
    requested = fromRequest.scope;
    requestSource = fromRequest.source;
  } else if (options.preferredBranchId) {
    requested = options.preferredBranchId;
    requestSource = "cookie";
  }

  let resetCookieAfterStaleSelection = false;

  const finalizeScope = async (scope: BranchScope): Promise<BranchScope> => {
    if (resetCookieAfterStaleSelection && scope.mode === "branch") {
      await setActiveBranchCookieOnServer(scope.branchId);
    }
    return scope;
  };

  if (requested === "all") {
    if (
      !options.allowConsolidated ||
      !userSeesAllBranches(options.role, options.permissions)
    ) {
      if (requestSource === "cookie") {
        resetCookieAfterStaleSelection = true;
        requested = null;
      } else {
        throw new TenantAccessError(
          "Consolidated view requires access to all branches",
          403
        );
      }
    } else {
      return { mode: "all" };
    }
  }

  if (requested) {
    const fromCookie = requestSource === "cookie";
    try {
      await assertUserCanAccessBranch(
        options.organizationId,
        options.userId,
        options.role,
        options.permissions,
        requested
      );
      return { mode: "branch", branchId: requested };
    } catch (error) {
      if (fromCookie && error instanceof TenantAccessError) {
        resetCookieAfterStaleSelection = true;
      } else {
        throw error;
      }
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: options.userId },
    select: { lastActiveBranchId: true },
  });

  if (user?.lastActiveBranchId) {
    try {
      await assertUserCanAccessBranch(
        options.organizationId,
        options.userId,
        options.role,
        options.permissions,
        user.lastActiveBranchId
      );
      return finalizeScope({
        mode: "branch",
        branchId: user.lastActiveBranchId,
      });
    } catch {
      /* fall through */
    }
  }

  let branches = await listAccessibleBranches(
    options.organizationId,
    options.userId,
    options.role,
    options.permissions
  );

  // Org admins see every active branch. An empty list means the organization
  // was created without one (seed, or signup before branch bootstrap). Create
  // the default branch so they can open the dashboard. Staff with no assigned
  // branch stay blocked.
  if (
    branches.length === 0 &&
    userSeesAllBranches(options.role, options.permissions)
  ) {
    await ensureOrganizationBranches(options.organizationId);
    branches = await listAccessibleBranches(
      options.organizationId,
      options.userId,
      options.role,
      options.permissions
    );
  }

  const fallback = branches[0];
  if (!fallback) {
    throw new TenantAccessError("No branch is available for your account", 403);
  }
  return finalizeScope({ mode: "branch", branchId: fallback.id });
}

export async function resolveOperationalBranchId(options: {
  organizationId: string;
  userId: string;
  role: Role;
  permissions: Permission[];
  request?: NextRequest;
  preferredBranchId?: string | null;
}): Promise<string> {
  const scope = await resolveBranchScope({
    ...options,
    allowConsolidated: false,
  });
  if (scope.mode === "all") {
    throw new TenantAccessError("A single branch is required for this action", 400);
  }
  return scope.branchId;
}

export async function setUserActiveBranch(
  organizationId: string,
  userId: string,
  role: Role,
  permissions: Permission[],
  branchId: string
) {
  await assertUserCanAccessBranch(
    organizationId,
    userId,
    role,
    permissions,
    branchId
  );
  await prisma.user.update({
    where: { id: userId },
    data: { lastActiveBranchId: branchId },
  });
  return branchId;
}

export async function replaceUserBranchAccess(
  organizationId: string,
  userId: string,
  branchIds: string[]
) {
  const uniqueIds = Array.from(new Set(branchIds));
  if (uniqueIds.length === 0) {
    throw new Error("Select at least one branch");
  }

  const valid = await prisma.branch.findMany({
    where: { organizationId, id: { in: uniqueIds }, isActive: true },
    select: { id: true },
  });
  if (valid.length !== uniqueIds.length) {
    throw new Error("One or more branches are invalid");
  }

  await prisma.$transaction([
    prisma.userBranch.deleteMany({ where: { userId } }),
    prisma.userBranch.createMany({
      data: uniqueIds.map((branchId) => ({ userId, branchId })),
    }),
  ]);
}