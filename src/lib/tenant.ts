import { cache } from "react";
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import {
  OrganizationStatus,
  Permission,
  Role,
  UserKind,
} from "@prisma/client";
import { authOptions } from "./auth";
import { prisma } from "./prisma";
import { isEmailVerified } from "./email-verification-shared";
import {
  assertSubscriptionAccess,
  getLastSuccessfulPaymentDate,
  lastSuccessfulPaymentNeededForAccessCheck,
} from "./subscription-lifecycle";

export class TenantAccessError extends Error {
  constructor(
    message: string,
    public status: number = 403
  ) {
    super(message);
    this.name = "TenantAccessError";
  }
}

const loadFreshTenantUser = cache(async function loadFreshTenantUser(
  userId: string
) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      permissions: true,
      emailVerifiedAt: true,
      userKind: true,
      organizationId: true,
    },
  });
});

export const getSessionContext = cache(async function getSessionContext() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return {
    session,
    userId: session.user.id,
    userKind: session.user.userKind,
    organizationId: session.user.organizationId ?? null,
    isPlatformAdmin: session.user.userKind === UserKind.PLATFORM_ADMIN,
  };
});

export async function requirePlatformAdmin() {
  const ctx = await getSessionContext();
  if (!ctx || !ctx.isPlatformAdmin) {
    throw new TenantAccessError("Platform admin access required", 401);
  }
  return ctx;
}

export async function requireTenantSession(options?: {
  allowExpiredSubscription?: boolean;
  request?: NextRequest;
}) {
  const ctx = await getSessionContext();
  if (!ctx?.session) {
    throw new TenantAccessError("Unauthorized", 401);
  }
  if (ctx.isPlatformAdmin) {
    throw new TenantAccessError(
      "Platform admins must use the platform dashboard",
      403
    );
  }
  if (!ctx.organizationId) {
    throw new TenantAccessError("No organization associated with this account", 403);
  }

  const freshUser = await loadFreshTenantUser(ctx.userId);
  if (!freshUser || freshUser.userKind !== UserKind.TENANT_USER) {
    throw new TenantAccessError("Unauthorized", 401);
  }
  if (freshUser.organizationId !== ctx.organizationId) {
    throw new TenantAccessError("Organization mismatch", 403);
  }

  if (!isEmailVerified(freshUser)) {
    throw new TenantAccessError(
      "Please verify your email address before continuing",
      403
    );
  }

  ctx.session.user.role = freshUser.role;
  ctx.session.user.permissions = freshUser.permissions;
  ctx.session.user.emailVerified = true;

  const org = await prisma.organization.findUnique({
    where: { id: ctx.organizationId },
    select: {
      id: true,
      status: true,
      subscriptionStatus: true,
      trialEndsAt: true,
      subscriptionEndsAt: true,
      limits: true,
      onboardingModeAtSignup: true,
      planId: true,
      plan: { select: { interval: true } },
    },
  });

  if (!org) {
    throw new TenantAccessError("Organization not found", 404);
  }

  if (org.status === OrganizationStatus.SUSPENDED) {
    throw new TenantAccessError("Your organization has been suspended", 403);
  }

  if (!options?.allowExpiredSubscription) {
    const now = new Date();
    const lastPaidAt = lastSuccessfulPaymentNeededForAccessCheck(org, now)
      ? await getLastSuccessfulPaymentDate(org.id)
      : null;
    assertSubscriptionAccess(org, now, lastPaidAt);
  }

  const base = {
    ...ctx,
    organizationId: ctx.organizationId,
    organization: org,
    userRole: freshUser.role as Role,
    userPermissions: freshUser.permissions,
  } as typeof ctx & {
    organizationId: string;
    organization: typeof org;
    userRole: Role;
    userPermissions: Permission[];
  };

  return base;
}

export function orgWhere(organizationId: string) {
  return { organizationId };
}

export function slugifyOrganizationName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "organization";
}

export async function allocateUniqueOrgSlug(baseName: string): Promise<string> {
  const base = slugifyOrganizationName(baseName);
  let slug = base;
  let attempt = 0;
  while (attempt < 100) {
    const existing = await prisma.organization.findUnique({ where: { slug } });
    if (!existing) return slug;
    attempt += 1;
    slug = `${base}-${attempt}`;
  }
  return `${base}-${Date.now()}`;
}
