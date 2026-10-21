import { NextRequest, NextResponse } from "next/server";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { CouponValidationError, lookupBillingCoupon } from "@/lib/coupon";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(
    request,
    "billing:coupon",
    RATE_LIMITS.couponCheck
  );
  if (limited) return limited;

  try {
    const ctx = await requireTenantSession({
      allowExpiredSubscription: true,
    });

    const code = request.nextUrl.searchParams.get("code") ?? "";
    if (!code.trim()) {
      return NextResponse.json({ valid: true, empty: true });
    }

    const coupon = await lookupBillingCoupon(ctx.organizationId, code);
    if (!coupon) {
      return NextResponse.json({ valid: true, empty: true });
    }

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discountPercent: coupon.discountPercent,
      discountAmount: coupon.discountAmount,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof CouponValidationError) {
      return NextResponse.json(
        { valid: false, error: error.message },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { valid: false, error: "Unable to check this coupon right now." },
      { status: 500 }
    );
  }
}
