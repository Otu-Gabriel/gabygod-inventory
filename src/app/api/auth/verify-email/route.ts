import { NextRequest, NextResponse } from "next/server";
import {
  resendVerificationEmail,
  verifyEmailWithToken,
} from "@/lib/email-verification";
import { getAppBaseUrl } from "@/lib/app-url";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(
    request,
    "auth:verify-email",
    RATE_LIMITS.verifyEmail
  );
  if (limited) return limited;

  const token = request.nextUrl.searchParams.get("token");
  const base = getAppBaseUrl();

  if (!token) {
    return NextResponse.redirect(`${base}/verify-email?error=missing_token`);
  }

  const result = await verifyEmailWithToken(token);

  if (!result.success) {
    const message = encodeURIComponent(result.error ?? "verification_failed");
    return NextResponse.redirect(`${base}/verify-email?error=${message}`);
  }

  const email = result.email
    ? `&email=${encodeURIComponent(result.email)}`
    : "";
  const emailChanged = result.emailChanged ? "&emailChanged=1" : "";
  return NextResponse.redirect(
    `${base}/login?verified=1${email}${emailChanged}`
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email } = body;

    if (!email || typeof email !== "string") {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const limited = await enforceRateLimit(
      request,
      "auth:verify-email-resend",
      RATE_LIMITS.verifyEmail,
      email.toLowerCase().trim()
    );
    if (limited) return limited;

    const result = await resendVerificationEmail(email);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      sent: result.sent,
      message:
        "If an unverified account exists for this email, a new verification link has been sent.",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to resend verification";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
