export type CouponDiscountFields = {
  discountPercent?: number | null;
  discountAmount?: number | null;
};

export function applyCouponDiscount(
  amount: number,
  coupon: CouponDiscountFields | null | undefined
): number {
  if (!coupon) return Math.max(0, amount);

  let next = amount;
  if (coupon.discountPercent) {
    next = Math.round(amount * (1 - coupon.discountPercent / 100));
  } else if (coupon.discountAmount) {
    next = amount - coupon.discountAmount;
  }
  return Math.max(0, next);
}
