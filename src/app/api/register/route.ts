import { NextRequest, NextResponse } from "next/server";

import { registerOrganization, CouponValidationError } from "@/lib/registration";
import { validatePassword } from "@/lib/password-policy";
import { getPlatformSettings } from "@/lib/platform-settings";
import { prisma } from "@/lib/prisma";
import { RegistrationMode } from "@prisma/client";
import {
  generatePaymentReference,
  getPaystackPublicKey,
  initializeTransaction,
} from "@/lib/paystack";
import { getEnabledRegistrationModes } from "@/lib/registration-modes";
import { sendUserVerificationEmail } from "@/lib/email-verification";
import { generateSubscriptionVerifyToken } from "@/lib/subscription-verify-token";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getAppBaseUrl } from "@/lib/app-url";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {

  const settings = await getPlatformSettings();

  const plans = await prisma.plan.findMany({

    where: { isActive: true },

    orderBy: { amount: "asc" },

    select: {

      id: true,

      name: true,

      description: true,

      amount: true,

      currency: true,

      interval: true,

      isDefault: true,

    },

  });



  const enabledRegistrationModes = getEnabledRegistrationModes(settings);



  return NextResponse.json({

    registrationOpen: settings.registrationOpen,

    enabledRegistrationModes,

    trialDays: settings.trialDays,

    platformName: settings.platformName,

    supportEmail: settings.supportEmail,

    currency: settings.currency,

    freeTierLimits: {

      maxUsers: settings.freeTierMaxUsers,

      maxProducts: settings.freeTierMaxProducts,

      maxEmployees: settings.freeTierMaxEmployees,

      allowExports: settings.freeTierAllowExports,

      allowReports: settings.freeTierAllowReports,

      allowInstallments: settings.freeTierAllowInstallments,

      allowAuditLogs: settings.freeTierAllowAuditLogs,

    },

    plans,

    paystackPublicKey: getPaystackPublicKey(),

  });

}



export async function POST(request: NextRequest) {

  try {

    const limited = await enforceRateLimit(request, "auth:register", RATE_LIMITS.register);
    if (limited) return limited;

    const body = await request.json();

    const {

      organizationName,

      ownerName,

      email,

      password,

      couponCode,

      planId,

      registrationChoice,

    } = body;



    if (!organizationName || !ownerName || !email || !password) {

      return NextResponse.json(

        { error: "Missing required fields" },

        { status: 400 }

      );

    }



    const passwordValidation = validatePassword(password);

    if (!passwordValidation.isValid) {

      return NextResponse.json(

        {

          error: "Password does not meet requirements",

          details: passwordValidation.errors,

        },

        { status: 400 }

      );

    }



    const result = await registerOrganization({
      organizationName,
      ownerName,
      email,
      password,
      couponCode,
      planId,
      registrationChoice: registrationChoice as RegistrationMode | undefined,
    });

    let verificationEmailSent = false;
    try {
      const mail = await sendUserVerificationEmail({
        userId: result.userId,
        email: email.toLowerCase().trim(),
        name: ownerName.trim(),
      });
      verificationEmailSent = mail.sent;
    } catch (mailError) {
      console.error("Failed to send verification email:", mailError);
    }

    if (result.requiresPayment && result.plan) {

      const reference = generatePaymentReference("reg");
      const verifyToken = generateSubscriptionVerifyToken();

      let amount = result.plan.amount;
      if (result.coupon?.discountPercent) {
        amount = Math.round(amount * (1 - result.coupon.discountPercent / 100));
      } else if (result.coupon?.discountAmount) {
        amount = Math.max(0, amount - result.coupon.discountAmount);
      }



      const callbackUrl = `${getAppBaseUrl()}/register/complete?reference=${encodeURIComponent(reference)}&token=${encodeURIComponent(verifyToken)}`;

      const paystack = await initializeTransaction({

        email: email.toLowerCase().trim(),

        amount,

        reference,

        callbackUrl,

        plan: result.plan.paystackPlanCode ?? undefined,

        metadata: {

          organizationId: result.organizationId,

          planId: result.plan.id,

          type: "registration",

        },

      });



      await prisma.subscriptionPayment.create({

        data: {

          organizationId: result.organizationId,

          paystackReference: reference,

          paystackAccessCode: paystack.access_code,

          verifyToken,

          amount,

          currency: result.plan.currency,

          planId: result.plan.id,

          metadata: { email: email.toLowerCase().trim() },

        },

      });



      return NextResponse.json({
        success: true,
        requiresPayment: true,
        requiresEmailVerification: true,
        verificationEmailSent,
        authorizationUrl: paystack.authorization_url,
        reference,
      });
    }

    return NextResponse.json({
      success: true,
      requiresPayment: false,
      requiresEmailVerification: true,
      verificationEmailSent,
      subscriptionStatus: result.subscriptionStatus,
      trialEndsAt: result.trialEndsAt,
      message:
        "Registration successful. Check your email to verify your account before signing in.",
    });

  } catch (error) {
    if (error instanceof CouponValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const message =
      error instanceof Error ? error.message : "Registration failed";
    const publicMessages = new Set([
      "Registration is currently closed",
      "Please select a subscription plan",
    ]);
    console.error("Registration error:", error);
    return NextResponse.json(
      {
        error: publicMessages.has(message)
          ? message
          : "Registration could not be completed. Check your details and try again.",
      },
      { status: 400 }
    );
  }

}


