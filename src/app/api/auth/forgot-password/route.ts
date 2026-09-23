import { NextRequest, NextResponse } from "next/server";
import { requestPasswordReset } from "@/lib/password-reset";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email } = body;

    if (!email || typeof email !== "string") {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const limited = await enforceRateLimit(
      request,
      "auth:forgot-password",
      RATE_LIMITS.forgotPassword,
      email.toLowerCase().trim()
    );
    if (limited) return limited;

    const result = await requestPasswordReset(email);

    return NextResponse.json({
      success: result.success,
      sent: result.sent,
      message:
        "If an account exists for this email, a password reset link has been sent.",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to process request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
