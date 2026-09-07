"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { UserPreferencesProvider } from "@/contexts/UserPreferencesContext";
import { SystemSettingsProvider } from "@/contexts/SystemSettingsContext";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <SessionProvider>
        <SystemSettingsProvider>
          <UserPreferencesProvider>
            {children}
            <Toaster />
          </UserPreferencesProvider>
        </SystemSettingsProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}

