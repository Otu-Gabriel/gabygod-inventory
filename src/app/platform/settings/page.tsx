"use client";

import { useEffect, useState } from "react";
import { Loader2, Shield, Mail, Calendar, Coins } from "lucide-react";
import { PlatformPermission } from "@prisma/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformPageHeader } from "../components/PlatformPageHeader";
import { validatePassword, getPasswordPolicyText } from "@/lib/password-policy";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";
import { PLATFORM_CURRENCIES, getCurrencyMeta } from "@/lib/platform-currency";
import type { PlatformSettingsData } from "@/lib/platform-settings";
import { AppearanceSettings } from "@/app/(dashboard)/settings/components/AppearanceSettings";
import { PendingEmailChangeBanner } from "@/components/account/PendingEmailChangeBanner";
import { PlatformAccountDangerZone } from "@/components/account/PlatformAccountDangerZone";

interface PlatformAccount {
  id: string;
  name: string;
  email: string;
  pendingEmail?: string | null;
  role: string;
  userKind: string;
  platformPermissions: PlatformPermission[];
  createdAt: string;
  updatedAt: string;
}

function AccountInfoSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64 mt-2" />
      </CardHeader>
      <CardContent className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full max-w-md" />
        ))}
      </CardContent>
    </Card>
  );
}

export default function PlatformSettingsPage() {
  const [account, setAccount] = useState<PlatformAccount | null>(null);
  const [platformSettings, setPlatformSettings] =
    useState<PlatformSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [billingLoading, setBillingLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingBilling, setSavingBilling] = useState(false);
  const [profile, setProfile] = useState({
    name: "",
    currentEmail: "",
    newEmail: "",
    pendingEmail: null as string | null,
  });
  const [cancellingEmailChange, setCancellingEmailChange] = useState(false);
  const [resendingEmailChange, setResendingEmailChange] = useState(false);
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  useEffect(() => {
    Promise.all([
      fetch("/api/platform/account")
        .then((r) => r.json())
        .then((data: PlatformAccount) => {
          setAccount(data);
          setProfile({
            name: data.name,
            currentEmail: data.email,
            newEmail: "",
            pendingEmail: data.pendingEmail ?? null,
          });
        }),
      fetch("/api/platform/settings")
        .then((r) => r.json())
        .then((data: PlatformSettingsData) => setPlatformSettings(data)),
    ])
      .catch(console.error)
      .finally(() => {
        setLoading(false);
        setBillingLoading(false);
      });
  }, []);

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/platform/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.name,
          email: profile.newEmail.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to update profile");
        return;
      }
      setAccount((prev) => (prev ? { ...prev, ...data } : data));
      setProfile((prev) => ({
        ...prev,
        currentEmail: data.email ?? prev.currentEmail,
        newEmail: "",
        pendingEmail: data.pendingEmail ?? null,
      }));
      if (data.emailChangePending) {
        toast.success("Confirmation sent", {
          description: data.confirmationSent
            ? `Check ${data.pendingEmail} to confirm your new email.`
            : "Email change requested, but confirmation could not be sent.",
        });
      } else if (data.confirmationResent) {
        toast.success("Confirmation resent");
      } else if (!data.unchanged) {
        toast.success("Profile updated");
      }
    } catch {
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEmailChange = async () => {
    setCancellingEmailChange(true);
    try {
      const res = await fetch("/api/platform/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelEmailChange: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to cancel email change");
        return;
      }
      setProfile((prev) => ({ ...prev, pendingEmail: null, newEmail: "" }));
      setAccount((prev) => (prev ? { ...prev, pendingEmail: null } : prev));
      toast.success("Email change cancelled");
    } catch {
      toast.error("Failed to cancel email change");
    } finally {
      setCancellingEmailChange(false);
    }
  };

  const handleResendEmailChange = async () => {
    setResendingEmailChange(true);
    try {
      const res = await fetch("/api/platform/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resendEmailChange: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to resend confirmation");
        return;
      }
      toast.success("Confirmation resent");
    } catch {
      toast.error("Failed to resend confirmation");
    } finally {
      setResendingEmailChange(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error("Passwords don't match");
      return;
    }
    const validation = validatePassword(passwordData.newPassword);
    if (!validation.isValid) {
      toast.error(validation.errors.join(". "));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/platform/account/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to change password");
        return;
      }
      toast.success("Password updated");
      setPasswordData({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    } catch {
      toast.error("Failed to change password");
    } finally {
      setSaving(false);
    }
  };

  const handleBillingSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!platformSettings) return;
    setSavingBilling(true);
    try {
      const res = await fetch("/api/platform/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(platformSettings),
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Failed to save billing settings");
        return;
      }
      const data = await res.json();
      setPlatformSettings(data);
      toast.success("Billing currency updated");
    } catch {
      toast.error("Failed to save billing settings");
    } finally {
      setSavingBilling(false);
    }
  };

  const currencyMeta = getCurrencyMeta(platformSettings?.currency ?? "GHS");

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Settings"
        description="Manage your platform admin account, profile, appearance, password, and billing currency."
      />

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="grid w-full max-w-2xl grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="billing">Billing</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-6">
          {loading && !account ? (
            <AccountInfoSkeleton />
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Profile information</CardTitle>
                  <CardDescription>
                    Update your name or request an email change. Your current
                    email stays active until the new one is confirmed.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleProfileUpdate} className="space-y-4 max-w-md">
                    {profile.pendingEmail && (
                      <PendingEmailChangeBanner
                        pendingEmail={profile.pendingEmail}
                        onCancel={handleCancelEmailChange}
                        onResend={handleResendEmailChange}
                        cancelling={cancellingEmailChange}
                        resending={resendingEmailChange}
                      />
                    )}
                    <div className="space-y-2">
                      <Label htmlFor="name">Full name</Label>
                      <Input
                        id="name"
                        value={profile.name}
                        onChange={(e) =>
                          setProfile({ ...profile, name: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="current-email">Current email</Label>
                      <Input
                        id="current-email"
                        type="email"
                        value={profile.currentEmail}
                        readOnly
                        disabled
                        className="bg-muted/40"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-email">New email address</Label>
                      <Input
                        id="new-email"
                        type="email"
                        placeholder="Leave blank to keep current email"
                        value={profile.newEmail}
                        onChange={(e) =>
                          setProfile({ ...profile, newEmail: e.target.value })
                        }
                      />
                    </div>
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Saving…
                        </>
                      ) : (
                        "Update profile"
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Change password</CardTitle>
                  <CardDescription>
                    Keep your platform admin account secure
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handlePasswordChange} className="space-y-4 max-w-md">
                    <div className="space-y-2">
                      <Label htmlFor="currentPassword">Current password</Label>
                      <PasswordInput
                        id="currentPassword"
                        value={passwordData.currentPassword}
                        onChange={(e) =>
                          setPasswordData({
                            ...passwordData,
                            currentPassword: e.target.value,
                          })
                        }
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="newPassword">New password</Label>
                      <PasswordInput
                        id="newPassword"
                        value={passwordData.newPassword}
                        onChange={(e) =>
                          setPasswordData({
                            ...passwordData,
                            newPassword: e.target.value,
                          })
                        }
                        required
                        showPolicy
                      />
                      <p className="text-xs text-muted-foreground">
                        {getPasswordPolicyText()}
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="confirmPassword">Confirm new password</Label>
                      <PasswordInput
                        id="confirmPassword"
                        value={passwordData.confirmPassword}
                        onChange={(e) =>
                          setPasswordData({
                            ...passwordData,
                            confirmPassword: e.target.value,
                          })
                        }
                        required
                      />
                    </div>
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Changing…
                        </>
                      ) : (
                        "Change password"
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <PlatformAccountDangerZone />
            </>
          )}
        </TabsContent>

        <TabsContent value="appearance">
          <AppearanceSettings />
        </TabsContent>

        <TabsContent value="account">
          {loading && !account ? (
            <AccountInfoSkeleton />
          ) : account ? (
            <Card>
              <CardHeader>
                <CardTitle>Account details</CardTitle>
                <CardDescription>
                  Your platform administrator account information
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-lg border p-4">
                    <Shield className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Account type</p>
                      <p className="font-medium">Platform administrator</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-lg border p-4">
                    <Mail className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Email</p>
                      <p className="font-medium truncate">{account.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-lg border p-4">
                    <Calendar className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Member since</p>
                      <p className="font-medium">
                        {formatDate(account.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-lg border p-4">
                    <Calendar className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Last updated</p>
                      <p className="font-medium">
                        {formatDate(account.updatedAt)}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-sm font-medium">Platform permissions</p>
                  <div className="flex flex-wrap gap-2">
                    {account.platformPermissions.map((perm) => (
                      <Badge key={perm} variant="secondary" className="text-xs">
                        {perm.replace(/_/g, " ").toLowerCase()}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="billing">
          {billingLoading && !platformSettings ? (
            <AccountInfoSkeleton />
          ) : platformSettings ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Coins className="h-5 w-5 text-primary" />
                  Billing currency
                </CardTitle>
                <CardDescription>
                  Default currency for subscription plans, Paystack checkout, and
                  tenant registration pricing. New plans use this currency
                  automatically.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleBillingSave}
                  className="space-y-4 max-w-md"
                >
                  <div className="space-y-2">
                    <Label htmlFor="currency">Platform billing currency</Label>
                    <select
                      id="currency"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={platformSettings.currency}
                      onChange={(e) =>
                        setPlatformSettings({
                          ...platformSettings,
                          currency: e.target.value,
                        })
                      }
                    >
                      {PLATFORM_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">
                    <p className="text-muted-foreground">Current selection</p>
                    <p className="mt-1 font-medium">
                      {currencyMeta.label}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Example: {currencyMeta.symbol}150.00 / month on plans and
                      checkout.
                    </p>
                  </div>

                  <Button type="submit" disabled={savingBilling}>
                    {savingBilling ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving…
                      </>
                    ) : (
                      "Save currency"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
