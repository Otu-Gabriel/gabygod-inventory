export const DEFAULT_UI_FONT_SCALE = 90;
export const DEFAULT_THEME_PREFERENCE = "system";

export const UI_FONT_SCALE_MIN = 75;
export const UI_FONT_SCALE_MAX = 120;

export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const UI_FONT_SCALE_OPTIONS: { value: string; label: string }[] = [
  { value: "75", label: "75% — Minimum" },
  { value: "80", label: "80% — Very compact" },
  { value: "85", label: "85% — Compact" },
  { value: "90", label: "90% — Slightly smaller (default)" },
  { value: "95", label: "95% — Balanced" },
  { value: "100", label: "100% — Browser default" },
  { value: "105", label: "105% — Slightly larger" },
  { value: "110", label: "110% — Large" },
  { value: "115", label: "115% — Very large" },
  { value: "120", label: "120% — Largest" },
];

export interface UserAppearancePreferences {
  uiFontScale: number;
  themePreference: ThemePreference;
}

export function normalizeUiFontScale(value: unknown): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < UI_FONT_SCALE_MIN || n > UI_FONT_SCALE_MAX) {
    return DEFAULT_UI_FONT_SCALE;
  }
  return n;
}

export function normalizeThemePreference(value: unknown): ThemePreference {
  if (
    typeof value === "string" &&
    THEME_PREFERENCES.includes(value as ThemePreference)
  ) {
    return value as ThemePreference;
  }
  return DEFAULT_THEME_PREFERENCE;
}

export function applyUiFontScale(scale: number) {
  if (typeof document === "undefined") return;
  document.documentElement.style.fontSize = `${scale}%`;
}

export function getDefaultAppearancePreferences(): UserAppearancePreferences {
  return {
    uiFontScale: DEFAULT_UI_FONT_SCALE,
    themePreference: DEFAULT_THEME_PREFERENCE,
  };
}
