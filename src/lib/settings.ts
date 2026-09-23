import { prisma } from "@/lib/prisma";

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
    showReceiptDiscount: settings.showReceiptDiscount,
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
      showReceiptDiscount: true,
    };
  }
}

const PUBLIC_SETTING_KEYS = [
  "companyName",
  "logoUrl",
  "faviconUrl",
  "businessAddress",
  "businessPhone",
  "currency",
  "dateFormat",
  "timeFormat",
  "language",
  "showReceiptDiscount",
] as const;

export function toPublicSystemSettings(
  settings: Awaited<ReturnType<typeof getOrganizationSettings>>
) {
  const out: Record<string, unknown> = {};
  for (const key of PUBLIC_SETTING_KEYS) {
    out[key] = settings[key];
  }
  return out;
}

export function clearSettingsCache(organizationId?: string) {
  if (organizationId) {
    cache.delete(organizationId);
  } else {
    cache.clear();
  }
}
