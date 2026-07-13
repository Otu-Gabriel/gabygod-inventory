import { randomBytes } from "crypto";
import { prisma } from "./prisma";
import { isSmtpConfigured, sendSmtpEmail } from "./email/smtp";
import { getPlatformSettings } from "./platform-settings";

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

function buildVerificationUrl(token: string): string {
  const base = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
}

export async function issueEmailVerificationToken(
  userId: string
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const emailVerificationExpires = new Date(Date.now() + VERIFICATION_TTL_MS);

  await prisma.user.update({
    where: { id: userId },
    data: {
      emailVerificationToken: token,
      emailVerificationExpires,
      emailVerifiedAt: null,
    },
  });

  return token;
}

export async function sendUserVerificationEmail(input: {
  userId: string;
  email: string;
  name: string;
}): Promise<{ sent: boolean; verifyUrl: string }> {
  const token = await issueEmailVerificationToken(input.userId);
  const verifyUrl = buildVerificationUrl(token);
  const platform = await getPlatformSettings();
  const platformName = platform.platformName;

  const subject = `Verify your email — ${platformName}`;
  const text = [
    `Hi ${input.name},`,
    "",
    `Thanks for signing up with ${platformName}.`,
    "Please verify your email address by opening this link:",
    verifyUrl,
    "",
    "This link expires in 24 hours.",
    "",
    "If you did not create an account, you can ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;color:#111">
      <h2 style="margin-bottom:8px">Verify your email</h2>
      <p>Hi ${input.name},</p>
      <p>Thanks for signing up with <strong>${platformName}</strong>. Please confirm your email to finish onboarding.</p>
      <p style="margin:24px 0">
        <a href="${verifyUrl}" style="display:inline-block;background:#ea580c;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">
          Verify email address
        </a>
      </p>
      <p style="font-size:13px;color:#555">Or copy this link into your browser:<br/><a href="${verifyUrl}">${verifyUrl}</a></p>
      <p style="font-size:12px;color:#777">This link expires in 24 hours.</p>
    </div>
  `;

  if (isSmtpConfigured()) {
    await sendSmtpEmail({
      to: input.email,
      subject,
      text,
      html,
    });
    return { sent: true, verifyUrl };
  }

  console.warn(
    "[email-verification] SMTP not configured. Verification URL:",
    verifyUrl
  );
  return { sent: false, verifyUrl };
}

export async function verifyEmailWithToken(token: string): Promise<{
  success: boolean;
  error?: string;
  email?: string;
}> {
  if (!token?.trim()) {
    return { success: false, error: "Invalid verification link" };
  }

  const user = await prisma.user.findFirst({
    where: { emailVerificationToken: token.trim() },
    select: {
      id: true,
      email: true,
      emailVerificationExpires: true,
      emailVerifiedAt: true,
    },
  });

  if (!user) {
    return { success: false, error: "Invalid or expired verification link" };
  }

  if (user.emailVerifiedAt) {
    return { success: true, email: user.email };
  }

  if (
    user.emailVerificationExpires &&
    user.emailVerificationExpires < new Date()
  ) {
    return { success: false, error: "Verification link has expired" };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifiedAt: new Date(),
      emailVerificationToken: null,
      emailVerificationExpires: null,
    },
  });

  return { success: true, email: user.email };
}

export async function resendVerificationEmail(
  email: string
): Promise<{ success: boolean; error?: string; sent?: boolean }> {
  const normalized = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email: normalized },
    select: {
      id: true,
      email: true,
      name: true,
      emailVerifiedAt: true,
      userKind: true,
    },
  });

  if (!user) {
    // Avoid email enumeration
    return { success: true, sent: true };
  }

  if (user.emailVerifiedAt) {
    return { success: false, error: "Email is already verified" };
  }

  const result = await sendUserVerificationEmail({
    userId: user.id,
    email: user.email,
    name: user.name,
  });

  return { success: true, sent: result.sent };
}

export { isEmailVerified } from "./email-verification-shared";
