import type { Plan, RegistrationMode } from "@prisma/client";
import type { PlatformSettingsData } from "./platform-settings";

export interface OrganizationLimits {
  maxUsers: number | null;
  maxProducts: number | null;
  maxEmployees: number | null;
  allowExports: boolean;
  allowReports: boolean;
  allowInstallments: boolean;
  allowAuditLogs: boolean;
}

export function limitsFromPlatformFreeTier(
  settings: Pick<
    PlatformSettingsData,
    | "freeTierMaxUsers"
    | "freeTierMaxProducts"
    | "freeTierMaxEmployees"
    | "freeTierAllowExports"
    | "freeTierAllowReports"
    | "freeTierAllowInstallments"
    | "freeTierAllowAuditLogs"
  >
): OrganizationLimits {
  return {
    maxUsers: settings.freeTierMaxUsers,
    maxProducts: settings.freeTierMaxProducts,
    maxEmployees: settings.freeTierMaxEmployees,
    allowExports: settings.freeTierAllowExports,
    allowReports: settings.freeTierAllowReports,
    allowInstallments: settings.freeTierAllowInstallments,
    allowAuditLogs: settings.freeTierAllowAuditLogs,
  };
}

export function limitsFromPlan(plan: Plan): OrganizationLimits {
  return {
    maxUsers: plan.maxUsers,
    maxProducts: plan.maxProducts,
    maxEmployees: plan.maxEmployees,
    allowExports: plan.allowExports,
    allowReports: plan.allowReports,
    allowInstallments: plan.allowInstallments,
    allowAuditLogs: plan.allowAuditLogs,
  };
}

export function unlimitedLimits(): OrganizationLimits {
  return {
    maxUsers: null,
    maxProducts: null,
    maxEmployees: null,
    allowExports: true,
    allowReports: true,
    allowInstallments: true,
    allowAuditLogs: true,
  };
}

export function parseOrganizationLimits(raw: unknown): OrganizationLimits | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  return {
    maxUsers: typeof o.maxUsers === "number" ? o.maxUsers : null,
    maxProducts: typeof o.maxProducts === "number" ? o.maxProducts : null,
    maxEmployees: typeof o.maxEmployees === "number" ? o.maxEmployees : null,
    allowExports: typeof o.allowExports === "boolean" ? o.allowExports : true,
    allowReports: typeof o.allowReports === "boolean" ? o.allowReports : true,
    allowInstallments:
      typeof o.allowInstallments === "boolean" ? o.allowInstallments : true,
    allowAuditLogs: typeof o.allowAuditLogs === "boolean" ? o.allowAuditLogs : true,
  };
}

export function limitsForRegistrationMode(
  mode: RegistrationMode,
  platformSettings: PlatformSettingsData,
  plan?: Plan | null
): OrganizationLimits {
  if (mode === "FREE_TIER") {
    return limitsFromPlatformFreeTier(platformSettings);
  }
  if (plan) {
    return limitsFromPlan(plan);
  }
  return unlimitedLimits();
}
