import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  AutoSnapshotFrequency,
  Permission,
  ReportSnapshotType,
} from "@prisma/client";
import {
  clearSettingsCache,
  getOrganizationSettings,
  toPublicSystemSettings,
} from "@/lib/settings";
import { getPlatformSettings } from "@/lib/platform-settings";
import { isMidnightEndWindowTime } from "@/lib/daily-summary-time";
import { DateTime } from "luxon";
import { requireTenantSession, TenantAccessError, getSessionContext } from "@/lib/tenant";
import { isSafeExternalAssetUrl } from "@/lib/safe-external-url";

const AUTO_SNAPSHOT_FREQUENCIES = new Set<string>(
  Object.values(AutoSnapshotFrequency)
);
const AUTO_SNAPSHOT_TYPES = new Set<string>(Object.values(ReportSnapshotType));

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function publicPlatformBranding() {
  const platform = await getPlatformSettings();
  return {
    companyName: platform.platformName,
    logoUrl: null,
    faviconUrl: null,
    currency: "NGN",
    dateFormat: "MM/DD/YYYY",
    timeFormat: "12h",
    language: "en",
  };
}

export async function GET() {
  try {
    const sessionCtx = await getSessionContext();

    if (!sessionCtx?.session || sessionCtx.isPlatformAdmin) {
      return NextResponse.json(await publicPlatformBranding(), {
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }

    const ctx = await requireTenantSession({
      allowExpiredSubscription: true,
    });
    const settings = await getOrganizationSettings(ctx.organizationId);
    const canManage = hasPermission(
      ctx.session.user.permissions,
      Permission.MANAGE_SYSTEM_SETTINGS
    );
    const canViewSettings = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_SETTINGS
    );
    const payload =
      canManage || canViewSettings
        ? settings
        : toPublicSystemSettings(settings);

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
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
      dailySummaryEnabled,
      dailySummaryEmail,
      dailySummaryTime,
      dailySummaryTimezone,
      autoSnapshotEnabled,
      autoSnapshotFrequency,
      autoSnapshotType,
      autoSnapshotTime,
      autoSnapshotTimezone,
      autoSnapshotDayOfMonth,
      autoSnapshotDayOfWeek,
      autoSnapshotIncludeCost,
      showReceiptDiscount,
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

    if (logoUrl !== undefined && logoUrl !== null && String(logoUrl).trim()) {
      if (!isSafeExternalAssetUrl(String(logoUrl))) {
        return NextResponse.json(
          { error: "Logo URL must be a secure HTTPS URL from an allowed host" },
          { status: 400 }
        );
      }
    }
    if (faviconUrl !== undefined && faviconUrl !== null && String(faviconUrl).trim()) {
      if (!isSafeExternalAssetUrl(String(faviconUrl))) {
        return NextResponse.json(
          { error: "Favicon URL must be a secure HTTPS URL from an allowed host" },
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

    if (autoSnapshotTime !== undefined && autoSnapshotTime !== null) {
      const t = String(autoSnapshotTime).trim();
      if (!hmRe.test(t)) {
        return NextResponse.json(
          { error: "Auto snapshot time must be 24-hour HH:MM" },
          { status: 400 }
        );
      }
      if (isMidnightEndWindowTime(t)) {
        return NextResponse.json(
          { error: "Auto snapshot time cannot be 00:00" },
          { status: 400 }
        );
      }
    }
    if (autoSnapshotTimezone !== undefined && autoSnapshotTimezone !== null) {
      const z = String(autoSnapshotTimezone).trim();
      if (z && !DateTime.now().setZone(z).isValid) {
        return NextResponse.json({ error: "Invalid auto snapshot time zone" }, { status: 400 });
      }
    }
    if (
      autoSnapshotFrequency !== undefined &&
      !AUTO_SNAPSHOT_FREQUENCIES.has(String(autoSnapshotFrequency))
    ) {
      return NextResponse.json({ error: "Invalid auto snapshot frequency" }, { status: 400 });
    }
    if (
      autoSnapshotType !== undefined &&
      !AUTO_SNAPSHOT_TYPES.has(String(autoSnapshotType))
    ) {
      return NextResponse.json({ error: "Invalid auto snapshot type" }, { status: 400 });
    }
    if (autoSnapshotDayOfMonth !== undefined && autoSnapshotDayOfMonth !== null) {
      const day = Number(autoSnapshotDayOfMonth);
      if (!Number.isInteger(day) || day < 1 || day > 28) {
        return NextResponse.json(
          { error: "Monthly snapshot day must be between 1 and 28" },
          { status: 400 }
        );
      }
    }
    if (autoSnapshotDayOfWeek !== undefined && autoSnapshotDayOfWeek !== null) {
      const weekday = Number(autoSnapshotDayOfWeek);
      if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
        return NextResponse.json(
          { error: "Weekly snapshot day must be 1 (Mon) through 7 (Sun)" },
          { status: 400 }
        );
      }
    }

    const existing = await prisma.organizationSettings.findUnique({
      where: { organizationId: ctx.organizationId },
      select: {
        autoSnapshotFrequency: true,
        autoSnapshotDayOfWeek: true,
        autoSnapshotDayOfMonth: true,
        autoSnapshotTimezone: true,
        autoSnapshotTime: true,
      },
    });

    const nextFrequency =
      autoSnapshotFrequency !== undefined
        ? (autoSnapshotFrequency as AutoSnapshotFrequency)
        : existing?.autoSnapshotFrequency;
    const nextDayOfWeek =
      autoSnapshotDayOfWeek !== undefined && autoSnapshotDayOfWeek !== null
        ? Number(autoSnapshotDayOfWeek)
        : existing?.autoSnapshotDayOfWeek;
    const nextDayOfMonth =
      autoSnapshotDayOfMonth !== undefined && autoSnapshotDayOfMonth !== null
        ? Number(autoSnapshotDayOfMonth)
        : existing?.autoSnapshotDayOfMonth;
    const nextTimezone =
      autoSnapshotTimezone !== undefined && autoSnapshotTimezone !== null
        ? String(autoSnapshotTimezone).trim() || "UTC"
        : existing?.autoSnapshotTimezone;
    const nextTime =
      autoSnapshotTime !== undefined && autoSnapshotTime !== null
        ? String(autoSnapshotTime).trim()
        : existing?.autoSnapshotTime;

    const scheduleChanged =
      Boolean(existing) &&
      (nextFrequency !== existing?.autoSnapshotFrequency ||
        nextDayOfWeek !== existing?.autoSnapshotDayOfWeek ||
        nextDayOfMonth !== existing?.autoSnapshotDayOfMonth ||
        nextTimezone !== existing?.autoSnapshotTimezone ||
        nextTime !== existing?.autoSnapshotTime);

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
        ...(autoSnapshotEnabled !== undefined && {
          autoSnapshotEnabled: Boolean(autoSnapshotEnabled),
        }),
        ...(autoSnapshotFrequency !== undefined && {
          autoSnapshotFrequency: autoSnapshotFrequency as AutoSnapshotFrequency,
        }),
        ...(autoSnapshotType !== undefined && {
          autoSnapshotType: autoSnapshotType as ReportSnapshotType,
        }),
        ...(autoSnapshotTime !== undefined &&
          autoSnapshotTime !== null && {
            autoSnapshotTime: String(autoSnapshotTime).trim(),
          }),
        ...(autoSnapshotTimezone !== undefined &&
          autoSnapshotTimezone !== null && {
            autoSnapshotTimezone: String(autoSnapshotTimezone).trim() || "UTC",
          }),
        ...(autoSnapshotDayOfMonth !== undefined &&
          autoSnapshotDayOfMonth !== null && {
            autoSnapshotDayOfMonth: Number(autoSnapshotDayOfMonth),
          }),
        ...(autoSnapshotDayOfWeek !== undefined &&
          autoSnapshotDayOfWeek !== null && {
            autoSnapshotDayOfWeek: Number(autoSnapshotDayOfWeek),
          }),
        ...(autoSnapshotIncludeCost !== undefined && {
          autoSnapshotIncludeCost: Boolean(autoSnapshotIncludeCost),
        }),
        ...(showReceiptDiscount !== undefined && {
          showReceiptDiscount: Boolean(showReceiptDiscount),
        }),
        ...(scheduleChanged && { lastAutoSnapshotKey: null }),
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
        autoSnapshotEnabled: Boolean(autoSnapshotEnabled),
        autoSnapshotFrequency:
          (autoSnapshotFrequency as AutoSnapshotFrequency) ??
          AutoSnapshotFrequency.MONTHLY_END,
        autoSnapshotType:
          (autoSnapshotType as ReportSnapshotType) ?? ReportSnapshotType.COMBINED,
        autoSnapshotTime: autoSnapshotTime
          ? String(autoSnapshotTime).trim()
          : "23:59",
        autoSnapshotTimezone: autoSnapshotTimezone
          ? String(autoSnapshotTimezone).trim()
          : "UTC",
        autoSnapshotDayOfMonth: autoSnapshotDayOfMonth
          ? Number(autoSnapshotDayOfMonth)
          : 1,
        autoSnapshotDayOfWeek: autoSnapshotDayOfWeek
          ? Number(autoSnapshotDayOfWeek)
          : 7,
        autoSnapshotIncludeCost: Boolean(autoSnapshotIncludeCost),
        showReceiptDiscount:
          showReceiptDiscount === undefined
            ? true
            : Boolean(showReceiptDiscount),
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
