"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import {
  AutoSnapshotFrequency,
  ReportSnapshotType,
} from "@prisma/client";
import { SYSTEM_NAME } from "@/lib/branding";

export interface SystemSettings {
  companyName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  businessAddress: string | null;
  businessPhone: string | null;
  currency: string;
  dateFormat: string;
  timeFormat: string;
  language: string;
  dailySummaryEnabled: boolean;
  dailySummaryEmail: string | null;
  dailySummaryTime: string;
  dailySummaryTimezone: string;
  autoSnapshotEnabled: boolean;
  autoSnapshotFrequency: AutoSnapshotFrequency;
  autoSnapshotType: ReportSnapshotType;
  autoSnapshotTime: string;
  autoSnapshotTimezone: string;
  autoSnapshotDayOfMonth: number;
  autoSnapshotDayOfWeek: number;
  autoSnapshotIncludeCost: boolean;
  showReceiptDiscount: boolean;
}

function normalizeSystemSettings(data: Record<string, unknown>): SystemSettings {
  return {
    companyName: (data.companyName as string) || SYSTEM_NAME,
    logoUrl: (data.logoUrl as string | null) ?? null,
    faviconUrl: (data.faviconUrl as string | null) ?? null,
    businessAddress: (data.businessAddress as string | null) ?? null,
    businessPhone: (data.businessPhone as string | null) ?? null,
    currency: (data.currency as string) || "USD",
    dateFormat: (data.dateFormat as string) || "MM/DD/YYYY",
    timeFormat: (data.timeFormat as string) || "12h",
    language: (data.language as string) || "en",
    dailySummaryEnabled: Boolean(data.dailySummaryEnabled),
    dailySummaryEmail:
      (data.dailySummaryEmail as string | null | undefined) ?? null,
    dailySummaryTime: (data.dailySummaryTime as string) || "09:00",
    dailySummaryTimezone: (data.dailySummaryTimezone as string) || "UTC",
    autoSnapshotEnabled: Boolean(data.autoSnapshotEnabled),
    autoSnapshotFrequency:
      (data.autoSnapshotFrequency as AutoSnapshotFrequency) ??
      AutoSnapshotFrequency.MONTHLY_END,
    autoSnapshotType:
      (data.autoSnapshotType as ReportSnapshotType) ??
      ReportSnapshotType.COMBINED,
    autoSnapshotTime: (data.autoSnapshotTime as string) || "23:59",
    autoSnapshotTimezone: (data.autoSnapshotTimezone as string) || "UTC",
    autoSnapshotDayOfMonth: Number(data.autoSnapshotDayOfMonth ?? 1),
    autoSnapshotDayOfWeek: Number(data.autoSnapshotDayOfWeek ?? 7),
    autoSnapshotIncludeCost: Boolean(data.autoSnapshotIncludeCost),
    showReceiptDiscount: data.showReceiptDiscount !== false,
  };
}

interface SystemSettingsContextValue {
  settings: SystemSettings | null;
  loading: boolean;
  updateSettings: (
    newSettings: Partial<SystemSettings>
  ) => Promise<{ success: boolean; error?: string }>;
  refresh: () => Promise<void>;
}

const SystemSettingsContext = createContext<SystemSettingsContextValue | null>(
  null
);

export function SystemSettingsProvider({
  children,
  initialSettings,
}: {
  children: React.ReactNode;
  initialSettings?: Record<string, unknown> | null;
}) {
  const { data: session, status } = useSession();
  const [settings, setSettings] = useState<SystemSettings | null>(
    initialSettings ? normalizeSystemSettings(initialSettings) : null
  );
  const [loading, setLoading] = useState(!initialSettings);
  const skipSeededFetch = useRef(Boolean(initialSettings));

  const fetchSettings = useCallback(async () => {
    try {
      const response = await fetch("/api/settings/system");
      if (response.ok) {
        const data = await response.json();
        setSettings(normalizeSystemSettings(data));
      }
    } catch (error) {
      console.error("Error fetching settings:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === "loading") return;
    if (skipSeededFetch.current) {
      skipSeededFetch.current = false;
      setLoading(false);
      return;
    }
    setLoading(true);
    void fetchSettings();
  }, [status, session?.user?.organizationId, fetchSettings]);

  const updateSettings = useCallback(
    async (newSettings: Partial<SystemSettings>) => {
      try {
        const response = await fetch("/api/settings/system", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(newSettings),
        });

        if (response.ok) {
          const data = await response.json();
          setSettings(normalizeSystemSettings(data));
          return { success: true };
        }

        const error = await response.json();
        return { success: false, error: error.error };
      } catch {
        return { success: false, error: "Failed to update settings" };
      }
    },
    []
  );

  const value = useMemo(
    () => ({
      settings,
      loading,
      updateSettings,
      refresh: fetchSettings,
    }),
    [settings, loading, updateSettings, fetchSettings]
  );

  return (
    <SystemSettingsContext.Provider value={value}>
      {children}
    </SystemSettingsContext.Provider>
  );
}

export function useSystemSettings() {
  const context = useContext(SystemSettingsContext);
  if (!context) {
    throw new Error(
      "useSystemSettings must be used within a SystemSettingsProvider"
    );
  }
  return context;
}
