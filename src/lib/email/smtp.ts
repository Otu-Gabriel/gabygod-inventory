import nodemailer from "nodemailer";
import { SYSTEM_NAME } from "../branding";
import { getPlatformSettings } from "../platform-settings";

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      (process.env.SMTP_FROM || process.env.SMTP_USER)
  );
}

/** Extract bare email from `Name <user@host>` or `user@host`. */
export function parseSmtpEmailAddress(raw: string): string {
  const trimmed = raw.trim();
  const bracketMatch = trimmed.match(/<([^>]+)>/);
  if (bracketMatch) {
    return bracketMatch[1].trim();
  }
  return trimmed;
}

/** Inbox sender name — always platform name; address from SMTP_FROM / SMTP_USER. */
export async function resolveSmtpFrom(): Promise<{
  name: string;
  address: string;
}> {
  const fromRaw = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim();
  const address = parseSmtpEmailAddress(fromRaw);

  let name = SYSTEM_NAME;
  try {
    const platform = await getPlatformSettings();
    name = platform.platformName?.trim() || SYSTEM_NAME;
  } catch {
    // use SYSTEM_NAME
  }

  return { name, address };
}

function getTransporter() {
  const host = process.env.SMTP_HOST!;
  const port = Number(process.env.SMTP_PORT || "465");
  const secure = process.env.SMTP_SECURE !== "false" && port === 465;
  const user = process.env.SMTP_USER!;
  const pass = process.env.SMTP_PASS!;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

export async function sendSmtpEmail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  if (!isSmtpConfigured()) {
    throw new Error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM (or SMTP_USER) in the environment."
    );
  }
  const from = await resolveSmtpFrom();
  const transporter = getTransporter();
  await transporter.sendMail({
    from,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
  });
}
