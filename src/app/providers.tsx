"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { UserPreferencesProvider } from "@/contexts/UserPreferencesContext";
import { SystemSettingsProvider } from "@/contexts/SystemSettingsContext";
import type { UserAppearancePreferences } from "@/lib/user-preferences";

export function Providers({
  children,
  initialSettings,
  initialAppearance,
}: {
  children: React.ReactNode;
  initialSettings?: Record<string, unknown> | null;
  initialAppearance?: UserAppearancePreferences | null;
}) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme={initialAppearance?.themePreference ?? "system"}
      enableSystem
      disableTransitionOnChange
    >
      <SessionProvider>
        <SystemSettingsProvider initialSettings={initialSettings}>
          <UserPreferencesProvider initialAppearance={initialAppearance}>
            {children}
            <Toaster />
          </UserPreferencesProvider>
        </SystemSettingsProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
