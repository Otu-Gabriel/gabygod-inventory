import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions, hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permission } from "@prisma/client";
import { clearSettingsCache, getOrganizationSettings } from "@/lib/settings";
import { getPlatformSettings } from "@/lib/platform-settings";
import { isMidnightEndWindowTime } from "@/lib/daily-summary-time";
import { DateTime } from "luxon";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (session?.user?.organizationId) {
      const settings = await getOrganizationSettings(session.user.organizationId);
      const full = await prisma.organizationSettings.findUnique({
        where: { organizationId: session.user.organizationId },
      });
      return NextResponse.json(full ?? settings, {
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }

    const platform = await getPlatformSettings();
    return NextResponse.json(
      {
        companyName: platform.platformName,
        logoUrl: null,
        faviconUrl: null,
        currency: "NGN",
        dateFormat: "MM/DD/YYYY",
        timeFormat: "12h",
        language: "en",
        uiFontScale: 90,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Error fetching system settings:", error);
    return NextResponse.json(
      { error: "Failed to fetch system settings" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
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

    const body = await request.json();
    const {
      companyName,
      logoUrl,
      faviconUrl,
      businessAddress,
      businessPhone,
      currency,
      dateFormat,
      timeFormat,
      language,
      uiFontScale,
      dailySummaryEnabled,
      dailySummaryEmail,
      dailySummaryTime,
      dailySummaryTimezone,
    } = body;

    const validCurrencies = ["USD", "EUR", "GBP", "NGN", "GHS", "JPY", "CNY"];
    const validDateFormats = [
      "MM/DD/YYYY",
      "DD/MM/YYYY",
      "YYYY-MM-DD",
      "DD MMM YYYY",
    ];
    const validTimeFormats = ["12h", "24h"];
    const validLanguages = ["en", "es", "fr", "de", "zh", "ja"];

    if (currency && !validCurrencies.includes(currency)) {
      return NextResponse.json({ error: "Invalid currency" }, { status: 400 });
    }
    if (dateFormat && !validDateFormats.includes(dateFormat)) {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }
    if (timeFormat && !validTimeFormats.includes(timeFormat)) {
      return NextResponse.json({ error: "Invalid time format" }, { status: 400 });
    }
    if (language && !validLanguages.includes(language)) {
      return NextResponse.json({ error: "Invalid language" }, { status: 400 });
    }
    if (uiFontScale !== undefined) {
      const n = Number(uiFontScale);
      if (!Number.isInteger(n) || n < 75 || n > 120) {
        return NextResponse.json(
          { error: "UI font scale must be an integer between 75 and 120" },
          { status: 400 }
        );
      }
    }

    const hmRe = /^([01]?\d|2[0-3]):[0-5]\d$/;
    if (dailySummaryTime !== undefined && dailySummaryTime !== null) {
      const t = String(dailySummaryTime).trim();
      if (!hmRe.test(t)) {
        return NextResponse.json(
          { error: "Daily summary time must be 24-hour HH:MM" },
          { status: 400 }
        );
      }
      if (isMidnightEndWindowTime(t)) {
        return NextResponse.json(
          { error: "Daily send time cannot be 00:00" },
          { status: 400 }
        );
      }
    }
    if (dailySummaryTimezone !== undefined && dailySummaryTimezone !== null) {
      const z = String(dailySummaryTimezone).trim();
      if (z && !DateTime.now().setZone(z).isValid) {
        return NextResponse.json({ error: "Invalid time zone" }, { status: 400 });
      }
    }
    if (dailySummaryEnabled === true) {
      const e = String(dailySummaryEmail ?? "").trim();
      if (!e || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
        return NextResponse.json(
          { error: "Valid email required for daily summary" },
          { status: 400 }
        );
      }
    }

    const settings = await prisma.organizationSettings.upsert({
      where: { organizationId: ctx.organizationId },
      update: {
        ...(companyName !== undefined && { companyName }),
        ...(logoUrl !== undefined && { logoUrl }),
        ...(faviconUrl !== undefined && { faviconUrl }),
        ...(businessAddress !== undefined && { businessAddress }),
        ...(businessPhone !== undefined && { businessPhone }),
        ...(currency && { currency }),
        ...(dateFormat && { dateFormat }),
        ...(timeFormat && { timeFormat }),
        ...(language && { language }),
        ...(uiFontScale !== undefined && { uiFontScale: Number(uiFontScale) }),
        ...(dailySummaryEnabled !== undefined && {
          dailySummaryEnabled: Boolean(dailySummaryEnabled),
        }),
        ...(dailySummaryEmail !== undefined && {
          dailySummaryEmail: dailySummaryEmail
            ? String(dailySummaryEmail).trim() || null
            : null,
        }),
        ...(dailySummaryTime !== undefined &&
          dailySummaryTime !== null && {
            dailySummaryTime: String(dailySummaryTime).trim(),
          }),
        ...(dailySummaryTimezone !== undefined &&
          dailySummaryTimezone !== null && {
            dailySummaryTimezone: String(dailySummaryTimezone).trim() || "UTC",
          }),
        updatedById: ctx.userId,
      },
      create: {
        organizationId: ctx.organizationId,
        companyName: companyName || "My Business",
        logoUrl: logoUrl || null,
        faviconUrl: faviconUrl || null,
        businessAddress: businessAddress || null,
        businessPhone: businessPhone || null,
        currency: currency || "NGN",
        dateFormat: dateFormat || "MM/DD/YYYY",
        timeFormat: timeFormat || "12h",
        language: language || "en",
        uiFontScale: uiFontScale !== undefined ? Number(uiFontScale) : 90,
        dailySummaryEnabled: Boolean(dailySummaryEnabled),
        dailySummaryEmail: dailySummaryEmail
          ? String(dailySummaryEmail).trim() || null
          : null,
        dailySummaryTime: dailySummaryTime
          ? String(dailySummaryTime).trim()
          : "09:00",
        dailySummaryTimezone: dailySummaryTimezone
          ? String(dailySummaryTimezone).trim()
          : "UTC",
        updatedById: ctx.userId,
      },
    });

    clearSettingsCache(ctx.organizationId);

    return NextResponse.json(settings, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error updating system settings:", error);
    return NextResponse.json(
      { error: "Failed to update system settings" },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
