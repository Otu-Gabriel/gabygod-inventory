"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { PlatformPageHeader } from "../components/PlatformPageHeader";

type Settings = {
  registrationOpen: boolean;
  registrationMode: string;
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
};

export default function PlatformSettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/platform/settings")
      .then((r) => r.json())
      .then(setSettings)
      .catch(console.error);
  }, []);

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch("/api/platform/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error("Save failed");
      toast.success("Platform settings saved");
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <p>Loading...</p>;

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Registration & limits"
        description="Control how new tenants sign up and what free-tier restrictions apply."
      >
        <Button onClick={save} disabled={saving}>
          {saving ? "Saving..." : "Save changes"}
        </Button>
      </PlatformPageHeader>

      <Card>
        <CardHeader>
          <CardTitle>Registration mode</CardTitle>
          <CardDescription>
            Applies to new sign-ups only. Existing tenants keep their original entitlement.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <Checkbox
              id="registrationOpen"
              checked={settings.registrationOpen}
              onCheckedChange={(v) =>
                setSettings({ ...settings, registrationOpen: Boolean(v) })
              }
            />
            <Label htmlFor="registrationOpen">Registration open</Label>
          </div>

          <div className="space-y-2">
            <Label>Onboarding mode for new tenants</Label>
            <select
              className="flex h-10 w-full max-w-md rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={settings.registrationMode}
              onChange={(e) =>
                setSettings({ ...settings, registrationMode: e.target.value })
              }
            >
              <option value="FREE_TIER">Free tier (with restrictions)</option>
              <option value="FREE_TRIAL">Free trial</option>
              <option value="PAY_BEFORE_ACCESS">Pay before access</option>
            </select>
          </div>

          {settings.registrationMode === "FREE_TRIAL" && (
            <div className="space-y-2">
              <Label htmlFor="trialDays">Trial length (days)</Label>
              <Input
                id="trialDays"
                type="number"
                min={1}
                className="max-w-xs"
                value={settings.trialDays}
                onChange={(e) =>
                  setSettings({ ...settings, trialDays: Number(e.target.value) })
                }
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="platformName">Platform name</Label>
            <Input
              id="platformName"
              value={settings.platformName}
              onChange={(e) =>
                setSettings({ ...settings, platformName: e.target.value })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Free tier restrictions</CardTitle>
          <CardDescription>
            Used when registration mode is Free tier. Platform admin can adjust these anytime for new free-tier sign-ups.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Max users</Label>
            <Input
              type="number"
              value={settings.freeTierMaxUsers}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  freeTierMaxUsers: Number(e.target.value),
                })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Max products</Label>
            <Input
              type="number"
              value={settings.freeTierMaxProducts}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  freeTierMaxProducts: Number(e.target.value),
                })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Max employees</Label>
            <Input
              type="number"
              value={settings.freeTierMaxEmployees}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  freeTierMaxEmployees: Number(e.target.value),
                })
              }
            />
          </div>
          <div className="space-y-3 sm:col-span-2">
            {[
              ["freeTierAllowExports", "Allow exports"],
              ["freeTierAllowReports", "Allow reports"],
              ["freeTierAllowInstallments", "Allow installments"],
              ["freeTierAllowAuditLogs", "Allow audit logs"],
            ].map(([key, label]) => (
              <div key={key} className="flex items-center gap-2">
                <Checkbox
                  id={key}
                  checked={settings[key as keyof Settings] as boolean}
                  onCheckedChange={(v) =>
                    setSettings({ ...settings, [key]: Boolean(v) })
                  }
                />
                <Label htmlFor={key}>{label}</Label>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
