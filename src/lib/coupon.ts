import type { Coupon, Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export { applyCouponDiscount } from "./coupon-discount";

export class CouponValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CouponValidationError";
  }
}

export type CouponDiscount = Pick<
  Coupon,
  "id" | "code" | "discountPercent" | "discountAmount"
>;

export async function lookupActiveCoupon(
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

export function couponIdFromPaymentMetadata(
  metadata: Prisma.JsonValue | null | undefined
): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }
  const id = (metadata as Record<string, unknown>).couponId;
  return typeof id === "string" && id.trim() ? id : null;
}

export async function organizationHasRedeemedCoupon(
  organizationId: string,
  couponId: string
): Promise<boolean> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { couponId: true },
  });
  if (org?.couponId === couponId) return true;

  const payments = await prisma.subscriptionPayment.findMany({
    where: {
      organizationId,
      status: "success",
    },
    select: { metadata: true },
  });

  return payments.some(
    (payment) => couponIdFromPaymentMetadata(payment.metadata) === couponId
  );
}

export async function lookupBillingCoupon(
  organizationId: string,
  code?: string
): Promise<Coupon | null> {
  const coupon = await lookupActiveCoupon(code);
  if (!coupon) return null;

  const hasDiscount =
    (coupon.discountPercent != null && coupon.discountPercent > 0) ||
    (coupon.discountAmount != null && coupon.discountAmount > 0);

  if (!hasDiscount) {
    throw new CouponValidationError(
      "This coupon cannot be used on renewals or upgrades."
    );
  }

  if (await organizationHasRedeemedCoupon(organizationId, coupon.id)) {
    throw new CouponValidationError(
      "Your organization has already used this coupon."
    );
  }

  return coupon;
}

export function billingCouponMetadata(
  coupon: CouponDiscount,
  extra: Record<string, unknown>
): Prisma.InputJsonObject {
  return {
    ...extra,
    couponId: coupon.id,
    couponCode: coupon.code,
  };
}

export async function incrementCouponUse(
  couponId: string,
  tx: Prisma.TransactionClient | typeof prisma = prisma
) {
  await tx.coupon.update({
    where: { id: couponId },
    data: { usedCount: { increment: 1 } },
  });
}
