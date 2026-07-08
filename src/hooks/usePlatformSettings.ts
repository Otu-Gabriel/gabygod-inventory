"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlatformSettingsData } from "@/lib/platform-settings";
import { platformSettingsDefaults } from "@/lib/platform-settings";

export function usePlatformSettings() {
  const [settings, setSettings] = useState<PlatformSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setLoading(true);
    setError(null);
    return fetch("/api/platform/settings")
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load settings");
        return r.json();
      })
      .then((data: PlatformSettingsData) => {
        setSettings(data);
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Error");
        setSettings(platformSettingsDefaults);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    settings,
    loading,
    error,
    refresh,
    currency: settings?.currency ?? platformSettingsDefaults.currency,
  };
}
