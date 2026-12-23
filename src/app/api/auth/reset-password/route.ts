import { NextRequest, NextResponse } from "next/server";
import {
  resetPasswordWithToken,
  validatePasswordResetToken,
} from "@/lib/password-reset";
import { buildAuditMetadata } from "@/lib/audit";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(
    request,
    "auth:reset-password",
    RATE_LIMITS.resetPassword
  );
  if (limited) return limited;

  const token = request.nextUrl.searchParams.get("token");

  if (!token) {
    return NextResponse.json(
      { valid: false, error: "Invalid reset link" },
      { status: 400 }
    );
  }

  const result = await validatePasswordResetToken(token);

  if (!result.valid) {
    return NextResponse.json(
      { valid: false, error: result.error },
      { status: 400 }
    );
  }

  return NextResponse.json({ valid: true });
}

export async function POST(request: NextRequest) {
  try {
    const limited = await enforceRateLimit(
      request,
      "auth:reset-password",
      RATE_LIMITS.resetPassword
    );
    if (limited) return limited;

    const body = await request.json();
    const { token, password } = body;

    if (!token || typeof token !== "string") {
      return NextResponse.json({ error: "Invalid reset link" }, { status: 400 });
    }

    if (!password || typeof password !== "string") {
      return NextResponse.json(
        { error: "New password is required" },
        { status: 400 }
      );
    }

    const metadata = await buildAuditMetadata(request);
    const result = await resetPasswordWithToken(token, password, metadata);

    if (!result.success) {
      return NextResponse.json(
        {
          error: result.error,
          details: result.details,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Password reset successfully. You can now sign in.",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to reset password";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
