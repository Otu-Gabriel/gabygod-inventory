import { cache } from "react";
import { Permission } from "@prisma/client";
import { SYSTEM_NAME } from "@/lib/branding";
import { hasPermission } from "@/lib/permissions";
import { getPlatformSettings } from "@/lib/platform-settings";
import { prisma } from "@/lib/prisma";
import {
  getOrganizationSettings,
  toPublicSystemSettings,
} from "@/lib/settings";
import { getSessionContext } from "@/lib/tenant";
import {
  getDefaultAppearancePreferences,
  normalizeThemePreference,
  normalizeUiFontScale,
  type UserAppearancePreferences,
} from "@/lib/user-preferences";

function platformBrandingSettings(
  platformName: string,
  currency = "NGN"
): Record<string, unknown> {
  return {
    companyName: platformName || SYSTEM_NAME,
    logoUrl: null,
    faviconUrl: null,
    currency,
    dateFormat: "MM/DD/YYYY",
    timeFormat: "12h",
    language: "en",
  };
}

export const loadClientBootstrap = cache(async function loadClientBootstrap(): Promise<{
  settings: Record<string, unknown>;
  appearance: UserAppearancePreferences;
}> {
  const appearanceDefaults = getDefaultAppearancePreferences();

  try {
    const ctx = await getSessionContext();
    let settings: Record<string, unknown>;

    if (!ctx?.session || ctx.isPlatformAdmin || !ctx.organizationId) {
      const platform = await getPlatformSettings();
      settings = platformBrandingSettings(
        platform.platformName,
        platform.currency || "NGN"
      );
    } else {
      const orgSettings = await getOrganizationSettings(ctx.organizationId);
      const canManage = hasPermission(
        ctx.session.user.permissions,
        Permission.MANAGE_SYSTEM_SETTINGS
      );
      const canViewSettings = hasPermission(
        ctx.session.user.permissions,
        Permission.VIEW_SETTINGS
      );
      settings =
        canManage || canViewSettings
          ? (orgSettings as unknown as Record<string, unknown>)
          : toPublicSystemSettings(orgSettings);
    }

    let appearance = appearanceDefaults;
    if (ctx?.userId) {
      const user = await prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { uiFontScale: true, themePreference: true },
      });
      if (user) {
        appearance = {
          uiFontScale: normalizeUiFontScale(user.uiFontScale),
          themePreference: normalizeThemePreference(user.themePreference),
        };
      }
    }

    return { settings, appearance };
  } catch {
    return {
      settings: platformBrandingSettings(SYSTEM_NAME),
      appearance: appearanceDefaults,
    };
  }
});
