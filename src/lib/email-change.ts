import { prisma } from "./prisma";
import { isSmtpConfigured, sendSmtpEmail } from "./email/smtp";
import { getPlatformSettings } from "./platform-settings";
import { getAppBaseUrl } from "./app-url";
import {
  generateSecureToken,
  hashSecureToken,
} from "./secure-token";

export const EMAIL_CHANGE_TTL_MS = 24 * 60 * 60 * 1000;

export function normalizeEmailAddress(email: string): string {
  return email.toLowerCase().trim();
}

export function buildEmailVerificationUrl(token: string): string {
  return `${getAppBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
}

export async function isEmailAddressTaken(
  email: string,
  excludeUserId?: string
): Promise<boolean> {
  const normalized = normalizeEmailAddress(email);
  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalized }, { pendingEmail: normalized }],
      ...(excludeUserId ? { NOT: { id: excludeUserId } } : {}),
    },
    select: { id: true },
  });
  return Boolean(existing);
}

async function issuePendingEmailChangeToken(
  userId: string,
  pendingEmail: string
): Promise<string> {
  const token = generateSecureToken();
  const emailVerificationExpires = new Date(
    Date.now() + EMAIL_CHANGE_TTL_MS
  );

  await prisma.user.update({
    where: { id: userId },
    data: {
      pendingEmail,
      emailVerificationToken: hashSecureToken(token),
      emailVerificationExpires,
    },
  });

  return token;
}

export async function sendPendingEmailChangeVerification(input: {
  email: string;
  name: string;
  verifyUrl: string;
}): Promise<boolean> {
  const platform = await getPlatformSettings();
  const platformName = platform.platformName;

  const subject = `Confirm your new email — ${platformName}`;
  const text = [
    `Hi ${input.name},`,
    "",
    `You requested to change the email on your ${platformName} account to this address.`,
    "Confirm the change by opening this link:",
    input.verifyUrl,
    "",
    "This link expires in 24 hours.",
    "",
    "If you did not request this change, you can ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;color:#111">
      <h2 style="margin-bottom:8px">Confirm your new email</h2>
      <p>Hi ${input.name},</p>
      <p>You requested to change the email on your <strong>${platformName}</strong> account to <strong>${input.email}</strong>.</p>
      <p style="margin:24px 0">
        <a href="${input.verifyUrl}" style="display:inline-block;background:#ea580c;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">
          Confirm new email
        </a>
      </p>
      <p style="font-size:13px;color:#555">Or copy this link into your browser:<br/><a href="${input.verifyUrl}">${input.verifyUrl}</a></p>
      <p style="font-size:12px;color:#777">This link expires in 24 hours. Your current email stays active until you confirm.</p>
    </div>
  `;

  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV === "production") {
      console.error("[email-change] SMTP is not configured; email was not sent");
    } else {
      console.warn(
        "[email-change] SMTP not configured. Confirmation URL:",
        input.verifyUrl
      );
    }
    return false;
  }

  await sendSmtpEmail({
    to: input.email,
    subject,
    text,
    html,
  });
  return true;
}

export async function sendEmailChangeRequestedNotice(input: {
  currentEmail: string;
  pendingEmail: string;
  name: string;
}): Promise<boolean> {
  const platform = await getPlatformSettings();
  const platformName = platform.platformName;

  const subject = `Email change requested — ${platformName}`;
  const text = [
    `Hi ${input.name},`,
    "",
    `A request was made to change the email on your ${platformName} account to ${input.pendingEmail}.`,
    "Your current email remains active until the new address is confirmed.",
    "",
    "If you did not request this, sign in and secure your account immediately.",
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;color:#111">
      <h2 style="margin-bottom:8px">Email change requested</h2>
      <p>Hi ${input.name},</p>
      <p>Someone requested to change the email on your <strong>${platformName}</strong> account to <strong>${input.pendingEmail}</strong>.</p>
      <p>Your current email (<strong>${input.currentEmail}</strong>) stays active until the new address is confirmed.</p>
      <p style="font-size:12px;color:#777">If you did not request this, sign in and secure your account immediately.</p>
    </div>
  `;

  if (!isSmtpConfigured()) {
    console.warn(
      "[email-change] SMTP not configured. Skipped notice to current inbox:",
      input.currentEmail
    );
    return false;
  }

  await sendSmtpEmail({
    to: input.currentEmail,
    subject,
    text,
    html,
  });
  return true;
}

export async function requestPendingEmailChange(input: {
  userId: string;
  newEmail: string;
  name: string;
  currentEmail: string;
}): Promise<{
  pendingEmail: string;
  sent: boolean;
  verifyUrl: string;
  resent: boolean;
}> {
  const pendingEmail = normalizeEmailAddress(input.newEmail);
  const currentEmail = normalizeEmailAddress(input.currentEmail);

  if (pendingEmail === currentEmail) {
    throw new Error("New email must be different from your current email");
  }

  if (await isEmailAddressTaken(pendingEmail, input.userId)) {
    throw new Error("Email already exists");
  }

  const existing = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { pendingEmail: true },
  });

  const resent = existing?.pendingEmail === pendingEmail;
  const token = await issuePendingEmailChangeToken(input.userId, pendingEmail);
  const verifyUrl = buildEmailVerificationUrl(token);

  const sent = await sendPendingEmailChangeVerification({
    email: pendingEmail,
    name: input.name,
    verifyUrl,
  });

  try {
    await sendEmailChangeRequestedNotice({
      currentEmail,
      pendingEmail,
      name: input.name,
    });
  } catch (error) {
    console.error("Failed to notify current email about change request:", error);
  }

  return { pendingEmail, sent, verifyUrl, resent };
}

export async function cancelPendingEmailChange(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      pendingEmail: null,
      emailVerificationToken: null,
      emailVerificationExpires: null,
    },
  });
}

export async function completePendingEmailChange(
  userId: string,
  pendingEmail: string
): Promise<void> {
  if (await isEmailAddressTaken(pendingEmail, userId)) {
    throw new Error("Email is no longer available");
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      email: pendingEmail,
      pendingEmail: null,
      emailVerifiedAt: new Date(),
      emailVerificationToken: null,
      emailVerificationExpires: null,
    },
  });
}

export async function resendPendingEmailChangeVerification(input: {
  userId: string;
  name: string;
  pendingEmail: string;
}): Promise<{ sent: boolean; verifyUrl: string }> {
  const token = await issuePendingEmailChangeToken(
    input.userId,
    input.pendingEmail
  );
  const verifyUrl = buildEmailVerificationUrl(token);
  const sent = await sendPendingEmailChangeVerification({
    email: input.pendingEmail,
    name: input.name,
    verifyUrl,
  });
  return { sent, verifyUrl };
}
