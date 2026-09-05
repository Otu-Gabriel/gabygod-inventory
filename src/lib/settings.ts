import { prisma } from "@/lib/prisma";
import { SYSTEM_NAME } from "@/lib/branding";

const cache = new Map<
  string,
  {
    data: Awaited<ReturnType<typeof fetchSettings>>;
    ts: number;
  }
>();
const CACHE_DURATION = 60_000;

async function fetchSettings(organizationId: string) {
  let settings = await prisma.organizationSettings.findUnique({
    where: { organizationId },
  });

  if (!settings) {
    settings = await prisma.organizationSettings.create({
      data: {
        organizationId,
        companyName: "My Business",
        currency: "NGN",
      },
    });
  }

  return {
    organizationId: settings.organizationId,
    companyName: settings.companyName || "My Business",
    logoUrl: settings.logoUrl || null,
    faviconUrl: settings.faviconUrl || null,
    businessAddress: settings.businessAddress || null,
    businessPhone: settings.businessPhone || null,
    currency: settings.currency,
    dateFormat: settings.dateFormat,
    timeFormat: settings.timeFormat,
    language: settings.language,
    uiFontScale: settings.uiFontScale,
    dailySummaryEnabled: settings.dailySummaryEnabled,
    dailySummaryEmail: settings.dailySummaryEmail,
    dailySummaryTime: settings.dailySummaryTime,
    dailySummaryTimezone: settings.dailySummaryTimezone,
    autoSnapshotEnabled: settings.autoSnapshotEnabled,
    autoSnapshotFrequency: settings.autoSnapshotFrequency,
    autoSnapshotType: settings.autoSnapshotType,
    autoSnapshotTime: settings.autoSnapshotTime,
    autoSnapshotTimezone: settings.autoSnapshotTimezone,
    autoSnapshotDayOfMonth: settings.autoSnapshotDayOfMonth,
    autoSnapshotDayOfWeek: settings.autoSnapshotDayOfWeek,
    autoSnapshotIncludeCost: settings.autoSnapshotIncludeCost,
  };
}

export async function getOrganizationSettings(organizationId: string) {
  const now = Date.now();
  const hit = cache.get(organizationId);
  if (hit && now - hit.ts < CACHE_DURATION) {
    return hit.data;
  }

  try {
    const data = await fetchSettings(organizationId);
    cache.set(organizationId, { data, ts: now });
    return data;
  } catch (error) {
    console.error("Error fetching organization settings:", error);
    return {
      organizationId,
      companyName: "My Business",
      logoUrl: null,
      faviconUrl: null,
      businessAddress: null,
      businessPhone: null,
      currency: "NGN",
      dateFormat: "MM/DD/YYYY",
      timeFormat: "12h",
      language: "en",
      uiFontScale: 90,
      dailySummaryEnabled: false,
      dailySummaryEmail: null,
      dailySummaryTime: "09:00",
      dailySummaryTimezone: "UTC",
      autoSnapshotEnabled: false,
      autoSnapshotFrequency: "MONTHLY_END",
      autoSnapshotType: "COMBINED",
      autoSnapshotTime: "23:59",
      autoSnapshotTimezone: "UTC",
      autoSnapshotDayOfMonth: 1,
      autoSnapshotDayOfWeek: 7,
      autoSnapshotIncludeCost: false,
    };
  }
}

/** @deprecated Use getOrganizationSettings(organizationId) */
export async function getSystemSettings(organizationId?: string) {
  if (organizationId) {
    return getOrganizationSettings(organizationId);
  }
  try {
    const first = await prisma.organizationSettings.findFirst({
      orderBy: { organizationId: "asc" },
    });
    if (first) {
      return getOrganizationSettings(first.organizationId);
    }
  } catch (error) {
    console.error("Error fetching system settings, using defaults:", error);
  }
  return {
    organizationId: "",
    companyName: SYSTEM_NAME,
    logoUrl: null,
    faviconUrl: null,
    businessAddress: null,
    businessPhone: null,
    currency: "NGN",
    dateFormat: "MM/DD/YYYY",
    timeFormat: "12h",
    language: "en",
    uiFontScale: 90,
    dailySummaryEnabled: false,
    dailySummaryEmail: null,
    dailySummaryTime: "09:00",
    dailySummaryTimezone: "UTC",
    autoSnapshotEnabled: false,
    autoSnapshotFrequency: "MONTHLY_END",
    autoSnapshotType: "COMBINED",
    autoSnapshotTime: "23:59",
    autoSnapshotTimezone: "UTC",
    autoSnapshotDayOfMonth: 1,
    autoSnapshotDayOfWeek: 7,
    autoSnapshotIncludeCost: false,
  };
}

export function clearSettingsCache(organizationId?: string) {
  if (organizationId) {
    cache.delete(organizationId);
  } else {
    cache.clear();
  }
}
