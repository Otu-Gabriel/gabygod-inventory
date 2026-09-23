import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { isSmtpConfigured, sendSmtpEmail } from "./email/smtp";
import { getPlatformSettings } from "./platform-settings";
import { getAppBaseUrl } from "./app-url";
import { validatePassword } from "./password-policy";
import { auditLogger } from "./audit";
import {
  generateSecureToken,
  hashSecureToken,
  tokenLookupCandidates,
} from "./secure-token";

const RESET_TTL_MS = 60 * 60 * 1000;

function buildResetUrl(token: string): string {
  return `${getAppBaseUrl()}/reset-password?token=${encodeURIComponent(token)}`;
}

export async function issuePasswordResetToken(userId: string): Promise<string> {
  const token = generateSecureToken();
  const passwordResetExpires = new Date(Date.now() + RESET_TTL_MS);

  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordResetToken: hashSecureToken(token),
      passwordResetExpires,
    },
  });

  return token;
}

export async function sendPasswordResetEmail(input: {
  userId: string;
  email: string;
  name: string;
}): Promise<{ sent: boolean; resetUrl: string }> {
  const token = await issuePasswordResetToken(input.userId);
  const resetUrl = buildResetUrl(token);
  const platform = await getPlatformSettings();
  const platformName = platform.platformName;

  const subject = `Reset your password — ${platformName}`;
  const text = [
    `Hi ${input.name},`,
    "",
    `We received a request to reset your ${platformName} password.`,
    "Open this link to choose a new password:",
    resetUrl,
    "",
    "This link expires in 1 hour.",
    "",
    "If you did not request a password reset, you can ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;color:#111">
      <h2 style="margin-bottom:8px">Reset your password</h2>
      <p>Hi ${input.name},</p>
      <p>We received a request to reset your <strong>${platformName}</strong> password.</p>
      <p style="margin:24px 0">
        <a href="${resetUrl}" style="display:inline-block;background:#ea580c;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">
          Reset password
        </a>
      </p>
      <p style="font-size:13px;color:#555">Or copy this link into your browser:<br/><a href="${resetUrl}">${resetUrl}</a></p>
      <p style="font-size:12px;color:#777">This link expires in 1 hour. If you did not request this, you can ignore this email.</p>
    </div>
  `;

  if (isSmtpConfigured()) {
    await sendSmtpEmail({
      to: input.email,
      subject,
      text,
      html,
    });
    return { sent: true, resetUrl };
  }

  console.warn("[password-reset] SMTP not configured. Email was not sent.");
  if (process.env.NODE_ENV !== "production") {
    console.warn("[password-reset] Reset URL:", resetUrl);
  }
  return { sent: false, resetUrl };
}

export async function requestPasswordReset(
  email: string
): Promise<{ success: boolean; sent?: boolean }> {
  const normalized = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email: normalized },
    select: {
      id: true,
      email: true,
      name: true,
    },
  });

  if (!user) {
    return { success: true, sent: true };
  }

  const result = await sendPasswordResetEmail({
    userId: user.id,
    email: user.email,
    name: user.name,
  });

  return { success: true, sent: result.sent };
}

async function findUserByPasswordResetToken(token: string) {
  const candidates = tokenLookupCandidates(token);

  for (const candidate of candidates) {
    const user = await prisma.user.findFirst({
      where: { passwordResetToken: candidate },
      select: {
        id: true,
        passwordResetExpires: true,
      },
    });
    if (user) return user;
  }

  return null;
}

export async function validatePasswordResetToken(token: string): Promise<{
  valid: boolean;
  error?: string;
}> {
  if (!token?.trim()) {
    return { valid: false, error: "Invalid reset link" };
  }

  const user = await findUserByPasswordResetToken(token);

  if (!user) {
    return { valid: false, error: "Invalid or expired reset link" };
  }

  if (user.passwordResetExpires && user.passwordResetExpires < new Date()) {
    return { valid: false, error: "Reset link has expired" };
  }

  return { valid: true };
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string,
  metadata?: { ipAddress?: string; userAgent?: string }
): Promise<{ success: boolean; error?: string; details?: string[] }> {
  if (!token?.trim()) {
    return { success: false, error: "Invalid reset link" };
  }

  const passwordValidation = validatePassword(newPassword);
  if (!passwordValidation.isValid) {
    return {
      success: false,
      error: "Password does not meet requirements",
      details: passwordValidation.errors,
    };
  }

  const user = await findUserByPasswordResetToken(token);

  if (!user) {
    return { success: false, error: "Invalid or expired reset link" };
  }

  if (user.passwordResetExpires && user.passwordResetExpires < new Date()) {
    return { success: false, error: "Reset link has expired" };
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      passwordResetToken: null,
      passwordResetExpires: null,
    },
  });

  await auditLogger.passwordChanged(user.id, metadata);

  return { success: true };
}
