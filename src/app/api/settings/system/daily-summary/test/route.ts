import { NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { isSmtpConfigured } from "@/lib/email/smtp";
import { runDailySalesSummaryJob } from "@/lib/email/daily-sales-summary";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Sends a one-off test email (subject prefixed [Test]). Does not update last-sent. */
export async function POST() {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(
        ctx.session.user.permissions,
        Permission.MANAGE_SYSTEM_SETTINGS
      )
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    if (!isSmtpConfigured()) {
      return NextResponse.json(
        {
          error:
            "SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM in the server environment.",
        },
        { status: 400 }
      );
    }

    const result = await runDailySalesSummaryJob({
      forceTest: true,
      organizationId: ctx.organizationId,
    });
    if ("error" in result && result.error) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }
    if ("results" in result) {
      return NextResponse.json({ success: true, sentCount: result.results.filter((r) => r.sent).length });
    }
    if (!result.sent && "reason" in result) {
      if (result.reason === "invalid_send_time") {
        return NextResponse.json(
          {
            error:
              "Daily send time cannot be 00:00 (empty reporting window). Set a time of 00:01 or later, then save and try again.",
          },
          { status: 400 }
        );
      }
      return NextResponse.json(
        { error: `Cannot send test: ${result.reason}` },
        { status: 400 }
      );
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error sending daily summary test:", error);
    return NextResponse.json({ error: "Failed to send test email" }, { status: 500 });
  }
}
