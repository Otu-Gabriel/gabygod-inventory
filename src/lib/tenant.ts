import { getServerSession } from "next-auth";
import {
  OrganizationStatus,
  SubscriptionStatus,
  UserKind,
} from "@prisma/client";
import { authOptions } from "./auth";
import { prisma } from "./prisma";

export class TenantAccessError extends Error {
  constructor(
    message: string,
    public status: number = 403
  ) {
    super(message);
    this.name = "TenantAccessError";
  }
}

export async function getSessionContext() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return {
    session,
    userId: session.user.id,
    userKind: session.user.userKind,
    organizationId: session.user.organizationId ?? null,
    isPlatformAdmin: session.user.userKind === UserKind.PLATFORM_ADMIN,
  };
}

export async function requirePlatformAdmin() {
  const ctx = await getSessionContext();
  if (!ctx || !ctx.isPlatformAdmin) {
    throw new TenantAccessError("Platform admin access required", 401);
  }
  return ctx;
}

export async function requireTenantSession() {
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

  const org = await prisma.organization.findUnique({
    where: { id: ctx.organizationId },
    select: {
      id: true,
      status: true,
      subscriptionStatus: true,
      trialEndsAt: true,
      limits: true,
      onboardingModeAtSignup: true,
    },
  });

  if (!org) {
    throw new TenantAccessError("Organization not found", 404);
  }

  if (org.status === OrganizationStatus.SUSPENDED) {
    throw new TenantAccessError("Your organization has been suspended", 403);
  }

  if (org.subscriptionStatus === SubscriptionStatus.PENDING_PAYMENT) {
    throw new TenantAccessError("Payment required before access", 402);
  }

  if (
    org.subscriptionStatus === SubscriptionStatus.EXPIRED ||
    org.subscriptionStatus === SubscriptionStatus.CANCELLED
  ) {
    throw new TenantAccessError("Subscription expired. Please renew to continue.", 402);
  }

  if (org.subscriptionStatus === SubscriptionStatus.TRIALING && org.trialEndsAt) {
    if (new Date() > org.trialEndsAt) {
      throw new TenantAccessError("Trial expired. Please subscribe to continue.", 402);
    }
  }

  return {
    ...ctx,
    organizationId: ctx.organizationId,
    organization: org,
  } as typeof ctx & { organizationId: string; organization: typeof org };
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
