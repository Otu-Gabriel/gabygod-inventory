"use client";

import { useState, useEffect } from "react";
import { AutoSnapshotFrequency, ReportSnapshotType } from "@prisma/client";
import { SYSTEM_NAME } from "@/lib/branding";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, X, Image as ImageIcon, Mail, Camera, Receipt } from "lucide-react";
import { useSystemSettings } from "@/hooks/useSystemSettings";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { isMidnightEndWindowTime } from "@/lib/daily-summary-time";
import { SCHEDULE_TIMEZONE_OPTIONS } from "@/lib/timezone-options";
import {
  dashboardFormCardClass,
  dashboardFormCardContentClass,
  dashboardFormCardDescriptionClass,
  dashboardFormCardHeaderClass,
  dashboardFormCardTitleClass,
  dashboardPageSpacingClass,
} from "@/lib/dashboard-card";

const WEEKDAY_OPTIONS = [
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
  { value: "7", label: "Sunday" },
];

export function SystemPreferences() {
  const router = useRouter();
  const {
    settings,
    loading: settingsLoading,
    updateSettings,
  } = useSystemSettings();
  const [saving, setSaving] = useState(false);
  const [preferences, setPreferences] = useState({
    companyName: SYSTEM_NAME,
    logoUrl: null as string | null,
    faviconUrl: null as string | null,
    businessAddress: null as string | null,
    businessPhone: null as string | null,
    dateFormat: "MM/DD/YYYY",
    timeFormat: "12h",
    currency: "USD",
    language: "en",
    dailySummaryEnabled: false,
    dailySummaryEmail: null as string | null,
    dailySummaryTime: "09:00",
    dailySummaryTimezone: "UTC",
    autoSnapshotEnabled: false,
    autoSnapshotFrequency: AutoSnapshotFrequency.MONTHLY_END as AutoSnapshotFrequency,
    autoSnapshotType: ReportSnapshotType.COMBINED as ReportSnapshotType,
    autoSnapshotTime: "23:59",
    autoSnapshotTimezone: "UTC",
    autoSnapshotDayOfMonth: 1,
    autoSnapshotDayOfWeek: 7,
    autoSnapshotIncludeCost: false,
    showReceiptDiscount: true,
  });
  const [sendingTest, setSendingTest] = useState(false);
  const [runningSnapshotTest, setRunningSnapshotTest] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [faviconFile, setFaviconFile] = useState<File | null>(null);
  const [faviconPreview, setFaviconPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);

  useEffect(() => {
    if (settings) {
      setPreferences({
        companyName: settings.companyName || SYSTEM_NAME,
        logoUrl: settings.logoUrl || null,
        faviconUrl: settings.faviconUrl || null,
        businessAddress: settings.businessAddress || null,
        businessPhone: settings.businessPhone || null,
        dateFormat: settings.dateFormat,
        timeFormat: settings.timeFormat,
        currency: settings.currency,
        language: settings.language,
        dailySummaryEnabled: settings.dailySummaryEnabled,
        dailySummaryEmail: settings.dailySummaryEmail,
        dailySummaryTime: settings.dailySummaryTime,
        dailySummaryTimezone: settings.dailySummaryTimezone,
        autoSnapshotEnabled: settings.autoSnapshotEnabled,
        autoSnapshotFrequency: settings.autoSnapshotFrequency,
        autoSnapshotType: settings.autoSnapshotType,
        autoSnapshotTime: settings.autoSnapshotTime,
        autoSnapshotTimezone: settings.autoSnapshotTimezone,
        autoSnapshotDayOfMonth: settings.autoSnapshotDayOfMonth,
        autoSnapshotDayOfWeek: settings.autoSnapshotDayOfWeek,
        autoSnapshotIncludeCost: settings.autoSnapshotIncludeCost,
        showReceiptDiscount: settings.showReceiptDiscount !== false,
      });
      setLogoPreview(settings.logoUrl || null);
      setFaviconPreview(settings.faviconUrl || null);
    }
  }, [settings]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast.error("Invalid file", {
          description: "Please select an image file (PNG, JPG, or similar).",
        });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("File too large", {
          description: "Logo must be 5MB or less.",
        });
        return;
      }
      setLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFaviconChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast.error("Invalid file", {
          description: "Please select an image file for the favicon.",
        });
        return;
      }
      if (file.size > 1 * 1024 * 1024) {
        toast.error("File too large", {
          description: "Favicon must be 1MB or less.",
        });
        return;
      }
      setFaviconFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setFaviconPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const uploadLogo = async (): Promise<string | null> => {
    if (!logoFile) return preferences.logoUrl;

    try {
      setUploadingLogo(true);
      const uploadFormData = new FormData();
      uploadFormData.append("file", logoFile);

      const response = await fetch("/api/upload", {
        method: "POST",
        body: uploadFormData,
      });

      if (response.ok) {
        const data = await response.json();
        return data.url;
      } else {
        throw new Error("Failed to upload logo");
      }
    } catch (error) {
      console.error("Error uploading logo:", error);
      toast.error("Upload failed", {
        description: "We couldn’t upload the logo. Check your connection and try again.",
      });
      return null;
    } finally {
      setUploadingLogo(false);
    }
  };

  const uploadFavicon = async (): Promise<string | null> => {
    if (!faviconFile) return preferences.faviconUrl;

    try {
      setUploadingFavicon(true);
      const uploadFormData = new FormData();
      uploadFormData.append("file", faviconFile);

      const response = await fetch("/api/upload", {
        method: "POST",
        body: uploadFormData,
      });

      if (response.ok) {
        const data = await response.json();
        return data.url;
      } else {
        throw new Error("Failed to upload favicon");
      }
    } catch (error) {
      console.error("Error uploading favicon:", error);
      toast.error("Upload failed", {
        description: "We couldn’t upload the favicon. Check your connection and try again.",
      });
      return null;
    } finally {
      setUploadingFavicon(false);
    }
  };

  const validateScheduleTimes = () => {
    if (isMidnightEndWindowTime(preferences.dailySummaryTime)) {
      toast.error("Invalid daily summary time", {
        description: "00:00 is not allowed. Use 00:01 or later.",
      });
      return false;
    }
    if (isMidnightEndWindowTime(preferences.autoSnapshotTime)) {
      toast.error("Invalid snapshot time", {
        description: "00:00 is not allowed. Use 00:01 or later.",
      });
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!validateScheduleTimes()) return;

    setSaving(true);

    try {
      let logoUrl = preferences.logoUrl;
      if (logoFile) {
        const uploadedLogoUrl = await uploadLogo();
        if (uploadedLogoUrl) {
          logoUrl = uploadedLogoUrl;
        } else {
          setSaving(false);
          return;
        }
      }

      let faviconUrl = preferences.faviconUrl;
      if (faviconFile) {
        const uploadedFaviconUrl = await uploadFavicon();
        if (uploadedFaviconUrl) {
          faviconUrl = uploadedFaviconUrl;
        } else {
          setSaving(false);
          return;
        }
      }

      const result = await updateSettings({
        ...preferences,
        logoUrl,
        faviconUrl,
      });

      if (result.success) {
        toast.success("Settings saved", {
          description: "Your system preferences have been updated.",
        });
        setLogoFile(null);
        setFaviconFile(null);
        router.refresh();
      } else {
        toast.error("Couldn’t save settings", {
          description: result.error || "Something went wrong. Try again.",
        });
      }
    } catch {
      toast.error("Couldn’t save settings", {
        description: "An unexpected error occurred. Try again in a moment.",
      });
    } finally {
      setSaving(false);
    }
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    setPreferences({ ...preferences, logoUrl: null });
  };

  const removeFavicon = () => {
    setFaviconFile(null);
    setFaviconPreview(null);
    setPreferences({ ...preferences, faviconUrl: null });
  };

  const sendTestSummaryEmail = async () => {
    if (isMidnightEndWindowTime(preferences.dailySummaryTime)) {
      toast.error("Invalid send time", {
        description: "00:00 is not allowed. Change the time, save, then test again.",
      });
      return;
    }
    if (!preferences.dailySummaryEmail?.trim()) {
      toast.error("Add a recipient email", {
        description: "Enter the address, save preferences, then run the test.",
      });
      return;
    }
    setSendingTest(true);
    try {
      const r = await fetch("/api/settings/system/daily-summary/test", {
        method: "POST",
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        toast.success("Test email sent");
      } else {
        toast.error("Test email failed", {
          description: typeof data.error === "string" ? data.error : "Check SMTP settings.",
        });
      }
    } catch {
      toast.error("Test email failed", { description: "Network error." });
    } finally {
      setSendingTest(false);
    }
  };

  const runAutoSnapshotTest = async () => {
    if (isMidnightEndWindowTime(preferences.autoSnapshotTime)) {
      toast.error("Invalid snapshot time", {
        description: "00:00 is not allowed. Change the time, save, then test again.",
      });
      return;
    }
    setRunningSnapshotTest(true);
    try {
      const r = await fetch("/api/settings/system/auto-snapshot/test", {
        method: "POST",
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.snapshotId) {
        toast.success("Test snapshot created", {
          description: "Open Snapshots to review it.",
        });
      } else {
        toast.error("Test snapshot failed", {
          description:
            typeof data.error === "string"
              ? data.error
              : typeof data.reason === "string"
                ? data.reason
                : "Save preferences first, then try again.",
        });
      }
    } catch {
      toast.error("Test snapshot failed", { description: "Network error." });
    } finally {
      setRunningSnapshotTest(false);
    }
  };

  if (settingsLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const timezoneSelect = (
    value: string,
    onChange: (value: string) => void,
    id: string
  ) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Select zone" />
      </SelectTrigger>
      <SelectContent>
        {!SCHEDULE_TIMEZONE_OPTIONS.some((z) => z.value === value) ? (
          <SelectItem value={value}>{value} (current)</SelectItem>
        ) : null}
        {SCHEDULE_TIMEZONE_OPTIONS.map((z) => (
          <SelectItem key={z.value} value={z.value}>
            {z.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className={dashboardPageSpacingClass}>
      {/* Company Branding - unchanged sections abbreviated in structure */}
      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={dashboardFormCardTitleClass}>Company Branding</CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Customize your company name, logo, and favicon
          </CardDescription>
        </CardHeader>
        <CardContent className={dashboardFormCardContentClass}>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="companyName">Company Name *</Label>
            <Input
              id="companyName"
              value={preferences.companyName}
              onChange={(e) =>
                setPreferences({ ...preferences, companyName: e.target.value })
              }
              placeholder={SYSTEM_NAME}
              required
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="logo">Company Logo</Label>
            <div className="flex items-start gap-4">
              <div className="flex-1">
                <Input
                  id="logo"
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  disabled={uploadingLogo}
                  className="cursor-pointer"
                />
              </div>
              {(logoPreview || preferences.logoUrl) && (
                <div className="relative">
                  <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-lg border bg-muted">
                    <Image
                      src={logoPreview || preferences.logoUrl || ""}
                      alt="Logo preview"
                      width={96}
                      height={96}
                      className="object-contain"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={removeLogo}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="favicon">Favicon</Label>
            <div className="flex items-start gap-4">
              <div className="flex-1">
                <Input
                  id="favicon"
                  type="file"
                  accept="image/*"
                  onChange={handleFaviconChange}
                  disabled={uploadingFavicon}
                  className="cursor-pointer"
                />
              </div>
              {(faviconPreview || preferences.faviconUrl) && (
                <div className="relative">
                  <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border bg-muted">
                    <Image
                      src={faviconPreview || preferences.faviconUrl || ""}
                      alt="Favicon preview"
                      width={64}
                      height={64}
                      className="object-contain"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={removeFavicon}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={dashboardFormCardTitleClass}>Business Information</CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Set your business address and contact information (used on receipts)
          </CardDescription>
        </CardHeader>
        <CardContent className={dashboardFormCardContentClass}>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="businessAddress">Business Address</Label>
            <Textarea
              id="businessAddress"
              value={preferences.businessAddress || ""}
              onChange={(e) =>
                setPreferences({
                  ...preferences,
                  businessAddress: e.target.value || null,
                })
              }
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="businessPhone">Business Phone</Label>
            <Input
              id="businessPhone"
              value={preferences.businessPhone || ""}
              onChange={(e) =>
                setPreferences({
                  ...preferences,
                  businessPhone: e.target.value || null,
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={dashboardFormCardTitleClass}>Date & Time Format</CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Customize how dates and times are displayed throughout the system
          </CardDescription>
        </CardHeader>
        <CardContent className={dashboardFormCardContentClass}>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="dateFormat">Date Format</Label>
            <Select
              value={preferences.dateFormat}
              onValueChange={(value) =>
                setPreferences({ ...preferences, dateFormat: value })
              }
            >
              <SelectTrigger id="dateFormat">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (US)</SelectItem>
                <SelectItem value="DD/MM/YYYY">DD/MM/YYYY (UK)</SelectItem>
                <SelectItem value="YYYY-MM-DD">YYYY-MM-DD (ISO)</SelectItem>
                <SelectItem value="DD MMM YYYY">DD MMM YYYY (Text)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="timeFormat">Time Format</Label>
            <Select
              value={preferences.timeFormat}
              onValueChange={(value) =>
                setPreferences({ ...preferences, timeFormat: value })
              }
            >
              <SelectTrigger id="timeFormat">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="12h">12-hour (AM/PM)</SelectItem>
                <SelectItem value="24h">24-hour</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={dashboardFormCardTitleClass}>Regional Settings</CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Set your preferred currency and language
          </CardDescription>
        </CardHeader>
        <CardContent className={dashboardFormCardContentClass}>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="currency">Currency</Label>
            <Select
              value={preferences.currency}
              onValueChange={(value) =>
                setPreferences({ ...preferences, currency: value })
              }
            >
              <SelectTrigger id="currency">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">USD - US Dollar ($)</SelectItem>
                <SelectItem value="EUR">EUR - Euro (€)</SelectItem>
                <SelectItem value="GBP">GBP - British Pound (£)</SelectItem>
                <SelectItem value="NGN">NGN - Nigerian Naira (₦)</SelectItem>
                <SelectItem value="GHS">GHS - Ghana Cedis (₵)</SelectItem>
                <SelectItem value="JPY">JPY - Japanese Yen (¥)</SelectItem>
                <SelectItem value="CNY">CNY - Chinese Yuan (¥)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs" htmlFor="language">Language</Label>
            <Select
              value={preferences.language}
              onValueChange={(value) =>
                setPreferences({ ...preferences, language: value })
              }
            >
              <SelectTrigger id="language">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="es">Español</SelectItem>
                <SelectItem value="fr">Français</SelectItem>
                <SelectItem value="de">Deutsch</SelectItem>
                <SelectItem value="zh">中文</SelectItem>
                <SelectItem value="ja">日本語</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={cn(dashboardFormCardTitleClass, "flex items-center gap-2")}>
            <Receipt className="h-3.5 w-3.5 text-primary" aria-hidden />
            Receipts
          </CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Control what customers see on printed sales receipts. The on-screen
            sale view always shows the full breakdown.
          </CardDescription>
        </CardHeader>
        <CardContent className={cn(dashboardFormCardContentClass, "space-y-4")}>
          <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-muted/30 p-4">
            <Checkbox
              id="showReceiptDiscount"
              checked={preferences.showReceiptDiscount}
              onCheckedChange={(v) =>
                setPreferences({
                  ...preferences,
                  showReceiptDiscount: v === true,
                })
              }
            />
            <div className="space-y-1">
              <Label htmlFor="showReceiptDiscount" className="cursor-pointer font-medium">
                Show discount and markup on receipts
              </Label>
              <p className="text-xs text-muted-foreground">
                When off, the receipt lists the final selling price only. Quantity
                × price is the line total, with no discount column.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={cn(dashboardFormCardTitleClass, "flex items-center gap-2")}>
            <Mail className="h-3.5 w-3.5 text-primary" aria-hidden />
            Daily sales summary (email)
          </CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Email sales for the current day from midnight through your send time.
          </CardDescription>
        </CardHeader>
        <CardContent className={cn(dashboardFormCardContentClass, "space-y-4")}>
          <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-muted/30 p-4">
            <Checkbox
              id="dailySummaryEnabled"
              checked={preferences.dailySummaryEnabled}
              onCheckedChange={(v) =>
                setPreferences({
                  ...preferences,
                  dailySummaryEnabled: v === true,
                })
              }
            />
            <Label htmlFor="dailySummaryEnabled" className="cursor-pointer font-medium">
              Send daily sales summary by email
            </Label>
          </div>
          <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label className="text-xs" htmlFor="dailySummaryEmail">Recipient email</Label>
              <Input
                id="dailySummaryEmail"
                type="email"
                value={preferences.dailySummaryEmail || ""}
                onChange={(e) =>
                  setPreferences({
                    ...preferences,
                    dailySummaryEmail: e.target.value || null,
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs" htmlFor="dailySummaryTime">Local send time</Label>
              <Input
                id="dailySummaryTime"
                type="time"
                value={preferences.dailySummaryTime}
                onChange={(e) =>
                  setPreferences({
                    ...preferences,
                    dailySummaryTime: e.target.value || "09:00",
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs" htmlFor="dailySummaryTimezone">Time zone</Label>
              {timezoneSelect(
                preferences.dailySummaryTimezone,
                (value) =>
                  setPreferences({ ...preferences, dailySummaryTimezone: value }),
                "dailySummaryTimezone"
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={sendingTest}
            onClick={sendTestSummaryEmail}
          >
            {sendingTest ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Sending…
              </>
            ) : (
              "Send test email"
            )}
          </Button>
        </CardContent>
      </Card>

      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={cn(dashboardFormCardTitleClass, "flex items-center gap-2")}>
            <Camera className="h-3.5 w-3.5 text-primary" aria-hidden />
            Automatic snapshots
          </CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Save business or inventory snapshots on a schedule. Runs on the same daily Vercel
            cron as email summaries (Hobby plan: once per day UTC). Only the latest due period
            is saved; older missed periods are skipped so catch-up does not create past-dated
            snapshots.
          </CardDescription>
        </CardHeader>
        <CardContent className={cn(dashboardFormCardContentClass, "space-y-4")}>
          <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-muted/30 p-4">
            <Checkbox
              id="autoSnapshotEnabled"
              checked={preferences.autoSnapshotEnabled}
              onCheckedChange={(v) =>
                setPreferences({
                  ...preferences,
                  autoSnapshotEnabled: v === true,
                })
              }
            />
            <Label htmlFor="autoSnapshotEnabled" className="cursor-pointer font-medium">
              Enable automatic snapshots
            </Label>
          </div>

          <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-xs">Frequency</Label>
              <Select
                value={preferences.autoSnapshotFrequency}
                onValueChange={(value) =>
                  setPreferences({
                    ...preferences,
                    autoSnapshotFrequency: value as AutoSnapshotFrequency,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AutoSnapshotFrequency.DAILY}>Daily</SelectItem>
                  <SelectItem value={AutoSnapshotFrequency.WEEKLY}>Weekly</SelectItem>
                  <SelectItem value={AutoSnapshotFrequency.MONTHLY_END}>
                    End of each month
                  </SelectItem>
                  <SelectItem value={AutoSnapshotFrequency.MONTHLY_DAY}>
                    Same day each month
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Snapshot type</Label>
              <Select
                value={preferences.autoSnapshotType}
                onValueChange={(value) =>
                  setPreferences({
                    ...preferences,
                    autoSnapshotType: value as ReportSnapshotType,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ReportSnapshotType.COMBINED}>
                    Business (sales + financial + inventory cards)
                  </SelectItem>
                  <SelectItem value={ReportSnapshotType.INVENTORY}>
                    Inventory (full product detail)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {preferences.autoSnapshotFrequency === AutoSnapshotFrequency.WEEKLY && (
              <div className="space-y-2">
                <Label className="text-xs">Day of week</Label>
                <Select
                  value={String(preferences.autoSnapshotDayOfWeek)}
                  onValueChange={(value) =>
                    setPreferences({
                      ...preferences,
                      autoSnapshotDayOfWeek: Number(value),
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAY_OPTIONS.map((day) => (
                      <SelectItem key={day.value} value={day.value}>
                        {day.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {preferences.autoSnapshotFrequency === AutoSnapshotFrequency.MONTHLY_DAY && (
              <div className="space-y-2">
                <Label className="text-xs">Day of month (1–28)</Label>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={preferences.autoSnapshotDayOfMonth}
                  onChange={(e) =>
                    setPreferences({
                      ...preferences,
                      autoSnapshotDayOfMonth: Math.min(
                        28,
                        Math.max(1, Number(e.target.value) || 1)
                      ),
                    })
                  }
                />
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs" htmlFor="autoSnapshotTime">Local run time</Label>
              <Input
                id="autoSnapshotTime"
                type="time"
                value={preferences.autoSnapshotTime}
                onChange={(e) =>
                  setPreferences({
                    ...preferences,
                    autoSnapshotTime: e.target.value || "23:59",
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs" htmlFor="autoSnapshotTimezone">Time zone</Label>
              {timezoneSelect(
                preferences.autoSnapshotTimezone,
                (value) =>
                  setPreferences({ ...preferences, autoSnapshotTimezone: value }),
                "autoSnapshotTimezone"
              )}
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-muted/20 p-3">
            <Checkbox
              id="autoSnapshotIncludeCost"
              checked={preferences.autoSnapshotIncludeCost}
              onCheckedChange={(v) =>
                setPreferences({
                  ...preferences,
                  autoSnapshotIncludeCost: v === true,
                })
              }
            />
            <Label htmlFor="autoSnapshotIncludeCost" className="cursor-pointer text-sm">
              Include cost and profit in automated snapshots
            </Label>
          </div>

          <Button
            type="button"
            variant="secondary"
            disabled={runningSnapshotTest}
            onClick={runAutoSnapshotTest}
          >
            {runningSnapshotTest ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating…
              </>
            ) : (
              "Run test snapshot now"
            )}
          </Button>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving || uploadingLogo || uploadingFavicon}>
          {saving || uploadingLogo || uploadingFavicon ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            "Save Preferences"
          )}
        </Button>
      </div>
    </div>
  );
}
