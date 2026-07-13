"use client";

import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Loader2, Monitor, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { useUserPreferences } from "@/contexts/UserPreferencesContext";
import {
  UI_FONT_SCALE_OPTIONS,
  type ThemePreference,
} from "@/lib/user-preferences";
import {
  dashboardFormCardClass,
  dashboardFormCardContentClass,
  dashboardFormCardDescriptionClass,
  dashboardFormCardHeaderClass,
  dashboardFormCardTitleClass,
  dashboardPageSpacingClass,
} from "@/lib/dashboard-card";
import { cn } from "@/lib/utils";

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export function AppearanceSettings() {
  const { preferences, loading, updatePreferences } = useUserPreferences();
  const [uiFontScale, setUiFontScale] = useState(preferences.uiFontScale);
  const [themePreference, setThemePreference] = useState(
    preferences.themePreference
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setUiFontScale(preferences.uiFontScale);
    setThemePreference(preferences.themePreference);
  }, [preferences.themePreference, preferences.uiFontScale]);

  const handleSave = async () => {
    setSaving(true);
    const result = await updatePreferences({ uiFontScale, themePreference });
    setSaving(false);

    if (result.success) {
      toast.success("Appearance saved", {
        description: "Your personal display settings have been updated.",
      });
    } else {
      toast.error("Couldn’t save appearance", {
        description: result.error || "Something went wrong. Try again.",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className={dashboardPageSpacingClass}>
      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={dashboardFormCardTitleClass}>
            Text & interface size
          </CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Choose how large text and controls appear for you only. Other users
            in your organization keep their own settings.
          </CardDescription>
        </CardHeader>
        <CardContent className={dashboardFormCardContentClass}>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="uiFontScale">
              Text / UI size
            </Label>
            <Select
              value={String(uiFontScale)}
              onValueChange={(value) => setUiFontScale(parseInt(value, 10))}
            >
              <SelectTrigger id="uiFontScale" className="w-full max-w-md">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {!UI_FONT_SCALE_OPTIONS.some(
                  (o) => o.value === String(uiFontScale)
                ) ? (
                  <SelectItem value={String(uiFontScale)}>
                    {uiFontScale}% (current)
                  </SelectItem>
                ) : null}
                {UI_FONT_SCALE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="max-w-md text-xs text-muted-foreground">
              Uses the browser’s base size (usually 16px) as 100%. Lower values
              make tables and forms more compact; higher values improve
              readability.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={dashboardFormCardTitleClass}>Theme</CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Pick light, dark, or match your device. This applies only to your
            account on this browser after you save.
          </CardDescription>
        </CardHeader>
        <CardContent className={dashboardFormCardContentClass}>
          <div className="grid max-w-md gap-2 sm:grid-cols-3">
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const selected = themePreference === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setThemePreference(option.value)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border p-3 text-xs transition-colors",
                    selected
                      ? "border-primary bg-primary/5 text-foreground"
                      : "border-border hover:border-primary/40"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="font-medium">{option.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            "Save appearance"
          )}
        </Button>
      </div>
    </div>
  );
}
