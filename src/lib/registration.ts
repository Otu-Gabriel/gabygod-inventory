import {
  OrganizationStatus,
  Permission,
  RegistrationMode,
  Role,
  SubscriptionStatus,
  UserKind,
  type Coupon,
  type Plan,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { getPlatformSettings } from "./platform-settings";
import {
  limitsForRegistrationMode,
  type OrganizationLimits,
} from "./organization-limits";
import { allocateUniqueOrgSlug } from "./tenant";
import {
  resolveRegistrationChoice,
  type RegistrationModeValue,
} from "./registration-modes";

function allTenantPermissions(): Permission[] {
  return Object.values(Permission).filter(
    (v): v is Permission => typeof v === "string"
  );
}

export interface RegisterInput {
  organizationName: string;
  ownerName: string;
  email: string;
  password: string;
  couponCode?: string;
  planId?: string;
  registrationChoice?: RegistrationModeValue | string;
}

export interface RegisterResult {
  organizationId: string;
  userId: string;
  slug: string;
  requiresPayment: boolean;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: Date | null;
  plan: Plan | null;
  limits: OrganizationLimits;
  coupon: Coupon | null;
}

export class CouponValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CouponValidationError";
  }
}

export async function lookupRegistrationCoupon(
  code?: string
): Promise<Coupon | null> {
  if (!code?.trim()) return null;

  const coupon = await prisma.coupon.findUnique({
    where: { code: code.trim().toUpperCase() },
  });

  if (!coupon) {
    throw new CouponValidationError(
      "This coupon code is not valid. Remove it to continue without a coupon, or enter a correct code."
    );
  }
  if (!coupon.isActive) {
    throw new CouponValidationError(
      "This coupon is no longer active. Remove it to continue without a coupon, or enter a correct code."
    );
  }
  if (coupon.expiresAt && coupon.expiresAt < new Date()) {
    throw new CouponValidationError(
      "This coupon has expired. Remove it to continue without a coupon, or enter a correct code."
    );
  }
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) {
    throw new CouponValidationError(
      "This coupon has reached its usage limit. Remove it to continue without a coupon, or enter a correct code."
    );
  }

  return coupon;
}

async function resolvePlan(planId?: string): Promise<Plan | null> {
  if (planId) {
    return prisma.plan.findFirst({ where: { id: planId, isActive: true } });
  }
  return prisma.plan.findFirst({ where: { isActive: true, isDefault: true } });
}

export async function registerOrganization(
  input: RegisterInput
): Promise<RegisterResult> {
  const platform = await getPlatformSettings();

  if (!platform.registrationOpen) {
    throw new Error("Registration is currently closed");
  }

  const email = input.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new Error("An account with this email already exists");
  }

  const coupon = await lookupRegistrationCoupon(input.couponCode);
  const mode = resolveRegistrationChoice(platform, input.registrationChoice);
  const plan =
    mode === "FREE_TIER" ? null : await resolvePlan(input.planId);

  if (
    (mode === "PAY_BEFORE_ACCESS" || mode === "FREE_TRIAL") &&
    !plan
  ) {
    throw new Error("Please select a subscription plan");
  }

  const limits = limitsForRegistrationMode(
    mode as RegistrationMode,
    platform,
    plan
  );

  let subscriptionStatus: SubscriptionStatus;
  let trialEndsAt: Date | null = null;
  let orgStatus: OrganizationStatus = OrganizationStatus.ACTIVE;
  const requiresPayment = mode === "PAY_BEFORE_ACCESS";

  switch (mode) {
    case "FREE_TIER":
      subscriptionStatus = SubscriptionStatus.ACTIVE;
      break;
    case "FREE_TRIAL": {
      subscriptionStatus = SubscriptionStatus.TRIALING;
      const days = platform.trialDays + (coupon?.extraTrialDays ?? 0);
      trialEndsAt = new Date();
      trialEndsAt.setDate(trialEndsAt.getDate() + days);
      break;
    }
    case "PAY_BEFORE_ACCESS":
      subscriptionStatus = SubscriptionStatus.PENDING_PAYMENT;
      orgStatus = OrganizationStatus.PENDING_PAYMENT;
      break;
    default:
      subscriptionStatus = SubscriptionStatus.ACTIVE;
  }

  const slug = await allocateUniqueOrgSlug(input.organizationName);
  const hashedPassword = await bcrypt.hash(input.password, 10);

  const result = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name: input.organizationName.trim(),
        slug,
        status: orgStatus,
        onboardingModeAtSignup: mode as RegistrationMode,
        subscriptionStatus,
        trialEndsAt,
        planId: plan?.id ?? null,
        couponId: coupon?.id ?? null,
        limits: limits as object,
      },
    });

    await tx.organizationSettings.create({
      data: {
        organizationId: org.id,
        companyName: input.organizationName.trim(),
        currency: plan?.currency ?? platform.currency,
      },
    });

    const user = await tx.user.create({
      data: {
        email,
        password: hashedPassword,
        name: input.ownerName.trim(),
        role: Role.ADMIN,
        userKind: UserKind.TENANT_USER,
        organizationId: org.id,
        permissions: allTenantPermissions(),
      },
    });

    if (coupon) {
      await tx.coupon.update({
        where: { id: coupon.id },
        data: { usedCount: { increment: 1 } },
      });
    }

    return { org, user };
  });

  return {
    organizationId: result.org.id,
    userId: result.user.id,
    slug: result.org.slug,
    requiresPayment,
    subscriptionStatus,
    trialEndsAt,
    plan,
    limits,
    coupon,
  };
}
