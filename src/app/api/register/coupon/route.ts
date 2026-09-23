import { NextRequest, NextResponse } from "next/server";
import {
  CouponValidationError,
  lookupRegistrationCoupon,
} from "@/lib/registration";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "auth:coupon", RATE_LIMITS.couponCheck);
  if (limited) return limited;

  const code = request.nextUrl.searchParams.get("code") ?? "";
  if (!code.trim()) {
    return NextResponse.json({ valid: true, empty: true });
  }

  try {
    await lookupRegistrationCoupon(code);
    return NextResponse.json({ valid: true });
  } catch (error) {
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
