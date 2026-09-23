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
import { useTheme } from "next-themes";
import {
  applyUiFontScale,
  DEFAULT_THEME_PREFERENCE,
  DEFAULT_UI_FONT_SCALE,
  getDefaultAppearancePreferences,
  normalizeThemePreference,
  normalizeUiFontScale,
  type ThemePreference,
  type UserAppearancePreferences,
} from "@/lib/user-preferences";

interface UserPreferencesContextValue {
  preferences: UserAppearancePreferences;
  loading: boolean;
  updatePreferences: (
    patch: Partial<UserAppearancePreferences>
  ) => Promise<{ success: boolean; error?: string }>;
  refreshPreferences: () => Promise<void>;
}

const UserPreferencesContext = createContext<UserPreferencesContextValue | null>(
  null
);

export function UserPreferencesProvider({
  children,
  initialAppearance,
}: {
  children: React.ReactNode;
  initialAppearance?: UserAppearancePreferences | null;
}) {
  const { data: session, status } = useSession();
  const { setTheme } = useTheme();
  const [preferences, setPreferences] = useState<UserAppearancePreferences>(
    initialAppearance ?? getDefaultAppearancePreferences()
  );
  const [loading, setLoading] = useState(!initialAppearance);
  const skipSeededFetch = useRef(Boolean(initialAppearance));

  const applyPreferences = useCallback(
    (next: UserAppearancePreferences) => {
      setPreferences(next);
      applyUiFontScale(next.uiFontScale);
      setTheme(next.themePreference);
    },
    [setTheme]
  );

  const refreshPreferences = useCallback(async () => {
    if (status !== "authenticated" || !session?.user?.id) {
      applyPreferences(getDefaultAppearancePreferences());
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/settings/appearance");
      if (response.ok) {
        const data = await response.json();
        applyPreferences({
          uiFontScale: normalizeUiFontScale(data.uiFontScale),
          themePreference: normalizeThemePreference(data.themePreference),
        });
      } else {
        applyPreferences(getDefaultAppearancePreferences());
      }
    } catch {
      applyPreferences(getDefaultAppearancePreferences());
    } finally {
      setLoading(false);
    }
  }, [applyPreferences, session?.user?.id, status]);

  useEffect(() => {
    if (status === "loading") return;

    if (skipSeededFetch.current) {
      skipSeededFetch.current = false;
      if (status === "unauthenticated") {
        applyPreferences(getDefaultAppearancePreferences());
      } else if (initialAppearance) {
        applyPreferences(initialAppearance);
      }
      setLoading(false);
      return;
    }

    if (status === "unauthenticated") {
      applyPreferences(getDefaultAppearancePreferences());
      setLoading(false);
      return;
    }

    void refreshPreferences();
  }, [applyPreferences, initialAppearance, refreshPreferences, status]);

  const updatePreferences = useCallback(
    async (patch: Partial<UserAppearancePreferences>) => {
      try {
        const response = await fetch("/api/settings/appearance", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          return {
            success: false,
            error:
              typeof data.error === "string"
                ? data.error
                : "Failed to save appearance preferences",
          };
        }

        const data = await response.json();
        applyPreferences({
          uiFontScale: normalizeUiFontScale(data.uiFontScale),
          themePreference: normalizeThemePreference(data.themePreference),
        });
        return { success: true };
      } catch {
        return { success: false, error: "Failed to save appearance preferences" };
      }
    },
    [applyPreferences]
  );

  const value = useMemo(
    () => ({
      preferences,
      loading,
      updatePreferences,
      refreshPreferences,
    }),
    [loading, preferences, refreshPreferences, updatePreferences]
  );

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences() {
  const context = useContext(UserPreferencesContext);
  if (!context) {
    return {
      preferences: {
        uiFontScale: DEFAULT_UI_FONT_SCALE,
        themePreference: DEFAULT_THEME_PREFERENCE as ThemePreference,
      },
      loading: false,
      updatePreferences: async () => ({
        success: false,
        error: "Appearance preferences are unavailable",
      }),
      refreshPreferences: async () => {},
    };
  }
  return context;
}
