import { RegistrationMode } from "@prisma/client";
import { prisma } from "./prisma";

export interface PlatformSettingsData {
  registrationOpen: boolean;
  registrationMode: RegistrationMode;
  trialDays: number;
  freeTierMaxUsers: number;
  freeTierMaxProducts: number;
  freeTierMaxEmployees: number;
  freeTierAllowExports: boolean;
  freeTierAllowReports: boolean;
  freeTierAllowInstallments: boolean;
  freeTierAllowAuditLogs: boolean;
  platformName: string;
  supportEmail: string | null;
}

let cached: PlatformSettingsData | null = null;
let cacheTimestamp = 0;
const CACHE_DURATION = 60_000;

const defaults: PlatformSettingsData = {
  registrationOpen: true,
  registrationMode: RegistrationMode.FREE_TIER,
  trialDays: 14,
  freeTierMaxUsers: 2,
  freeTierMaxProducts: 50,
  freeTierMaxEmployees: 5,
  freeTierAllowExports: false,
  freeTierAllowReports: true,
  freeTierAllowInstallments: false,
  freeTierAllowAuditLogs: false,
  platformName: "Reneset Management System",
  supportEmail: null,
};

export async function getPlatformSettings(): Promise<PlatformSettingsData> {
  const now = Date.now();
  if (cached && now - cacheTimestamp < CACHE_DURATION) {
    return cached;
  }

  try {
    let row = await prisma.platformSettings.findUnique({
      where: { id: "platform" },
    });

    if (!row) {
      row = await prisma.platformSettings.create({ data: { id: "platform" } });
    }

    cached = {
      registrationOpen: row.registrationOpen,
      registrationMode: row.registrationMode,
      trialDays: row.trialDays,
      freeTierMaxUsers: row.freeTierMaxUsers,
      freeTierMaxProducts: row.freeTierMaxProducts,
      freeTierMaxEmployees: row.freeTierMaxEmployees,
      freeTierAllowExports: row.freeTierAllowExports,
      freeTierAllowReports: row.freeTierAllowReports,
      freeTierAllowInstallments: row.freeTierAllowInstallments,
      freeTierAllowAuditLogs: row.freeTierAllowAuditLogs,
      platformName: row.platformName,
      supportEmail: row.supportEmail,
    };
    cacheTimestamp = now;
    return cached;
  } catch (error) {
    // Build time (e.g. Vercel) may not have a reachable database — use safe defaults.
    console.error("Error fetching platform settings, using defaults:", error);
    return defaults;
  }
}

export function clearPlatformSettingsCache() {
  cached = null;
  cacheTimestamp = 0;
}

export { defaults as platformSettingsDefaults };
