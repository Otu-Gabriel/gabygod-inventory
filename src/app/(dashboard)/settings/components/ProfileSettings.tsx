"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Loader2 } from "lucide-react";
import { validatePassword, getPasswordPolicyText } from "@/lib/password-policy";
import { toast } from "sonner";
import { PendingEmailChangeBanner } from "@/components/account/PendingEmailChangeBanner";
import { TenantAccountDangerZone } from "@/components/account/TenantAccountDangerZone";
import {
  dashboardFormCardClass,
  dashboardFormCardContentClass,
  dashboardFormCardDescriptionClass,
  dashboardFormCardHeaderClass,
  dashboardFormCardTitleClass,
  dashboardPageSpacingClass,
} from "@/lib/dashboard-card";

export function ProfileSettings() {
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [cancellingEmailChange, setCancellingEmailChange] = useState(false);
  const [resendingEmailChange, setResendingEmailChange] = useState(false);
  const [profile, setProfile] = useState({
    name: "",
    currentEmail: "",
    newEmail: "",
    pendingEmail: null as string | null,
  });
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [activeSection, setActiveSection] = useState<"profile" | "password">("profile");

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      setFetching(true);
      const response = await fetch("/api/settings/profile");
      if (response.ok) {
        const data = await response.json();
        setProfile({
          name: data.name || "",
          currentEmail: data.email || "",
          newEmail: "",
          pendingEmail: data.pendingEmail ?? null,
        });
      }
    } catch (error) {
      console.error("Error fetching profile:", error);
    } finally {
      setFetching(false);
    }
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch("/api/settings/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: profile.name,
          email: profile.newEmail.trim() || undefined,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setProfile((prev) => ({
          ...prev,
          currentEmail: data.email ?? prev.currentEmail,
          newEmail: "",
          pendingEmail: data.pendingEmail ?? null,
        }));

        if (data.emailChangePending) {
          toast.success("Confirmation sent", {
            description: data.confirmationSent
              ? `Check ${data.pendingEmail} to confirm your new email. Your current address stays active until then.`
              : "Email change requested, but confirmation could not be sent. Check SMTP settings or try resending.",
          });
        } else if (data.confirmationResent) {
          toast.success("Confirmation resent", {
            description: `We sent another link to ${data.pendingEmail}.`,
          });
        } else if (!data.unchanged) {
          toast.success("Profile updated", {
            description: "Your name has been saved.",
          });
        }
      } else {
        toast.error("Couldn’t update profile", {
          description: data.error || "Check your details and try again.",
        });
      }
    } catch {
      toast.error("Couldn’t update profile", {
        description: "An unexpected error occurred. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCancelEmailChange = async () => {
    setCancellingEmailChange(true);
    try {
      const response = await fetch("/api/settings/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelEmailChange: true }),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Couldn’t cancel email change");
        return;
      }
      setProfile((prev) => ({ ...prev, pendingEmail: null, newEmail: "" }));
      toast.success("Email change cancelled");
    } catch {
      toast.error("Couldn’t cancel email change");
    } finally {
      setCancellingEmailChange(false);
    }
  };

  const handleResendEmailChange = async () => {
    setResendingEmailChange(true);
    try {
      const response = await fetch("/api/settings/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resendEmailChange: true }),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Couldn’t resend confirmation");
        return;
      }
      toast.success("Confirmation resent", {
        description: data.confirmationSent
          ? `Check ${data.pendingEmail} for the confirmation link.`
          : "Could not send email. Check SMTP settings.",
      });
    } catch {
      toast.error("Couldn’t resend confirmation");
    } finally {
      setResendingEmailChange(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error("Passwords don’t match", {
        description: "Re-enter the new password in both fields.",
      });
      setLoading(false);
      return;
    }

    // Validate password policy
    const passwordValidation = validatePassword(passwordData.newPassword);
    if (!passwordValidation.isValid) {
      toast.error("Password too weak", {
        description: passwordValidation.errors.join(". "),
      });
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/settings/password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        toast.success("Password updated", {
          description: "Use your new password the next time you sign in.",
        });
        setPasswordData({
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        });
      } else {
        toast.error("Couldn’t change password", {
          description: data.error || "Check your current password and try again.",
        });
      }
    } catch (error) {
      toast.error("Couldn’t change password", {
        description: "An unexpected error occurred. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className={dashboardPageSpacingClass}>
      {/* Section Tabs */}
      <div className="flex gap-1 border-b">
        <button
          onClick={() => setActiveSection("profile")}
          className={`px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
            activeSection === "profile"
              ? "border-b-2 border-primary text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Profile Information
        </button>
        <button
          onClick={() => setActiveSection("password")}
          className={`px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
            activeSection === "password"
              ? "border-b-2 border-primary text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Change Password
        </button>
      </div>

      {/* Profile Information */}
      {activeSection === "profile" && (
        <Card className={dashboardFormCardClass}>
          <CardHeader className={dashboardFormCardHeaderClass}>
            <CardTitle className={dashboardFormCardTitleClass}>
              Profile Information
            </CardTitle>
            <CardDescription className={dashboardFormCardDescriptionClass}>
              Update your name or request an email change. Your current email
              stays active until the new one is confirmed.
            </CardDescription>
          </CardHeader>
          <CardContent className={dashboardFormCardContentClass}>
            <form onSubmit={handleProfileUpdate} className="space-y-3">
              {profile.pendingEmail && (
                <PendingEmailChangeBanner
                  pendingEmail={profile.pendingEmail}
                  onCancel={handleCancelEmailChange}
                  onResend={handleResendEmailChange}
                  cancelling={cancellingEmailChange}
                  resending={resendingEmailChange}
                />
              )}
              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-xs">
                  Full Name
                </Label>
                <Input
                  id="name"
                  className="h-9 text-sm"
                  type="text"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="current-email" className="text-xs">
                  Current email
                </Label>
                <Input
                  id="current-email"
                  className="h-9 text-sm bg-muted/40"
                  type="email"
                  value={profile.currentEmail}
                  readOnly
                  disabled
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-email" className="text-xs">
                  New email address
                </Label>
                <Input
                  id="new-email"
                  className="h-9 text-sm"
                  type="email"
                  placeholder="Leave blank to keep current email"
                  value={profile.newEmail}
                  onChange={(e) =>
                    setProfile({ ...profile, newEmail: e.target.value })
                  }
                />
              </div>
              <Button type="submit" size="sm" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Updating...
                  </>
                ) : (
                  "Update Profile"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Change Password */}
      {activeSection === "password" && (
        <Card className={dashboardFormCardClass}>
          <CardHeader className={dashboardFormCardHeaderClass}>
            <CardTitle className={dashboardFormCardTitleClass}>
              Change Password
            </CardTitle>
            <CardDescription className={dashboardFormCardDescriptionClass}>
              Update your password to keep your account secure
            </CardDescription>
          </CardHeader>
          <CardContent className={dashboardFormCardContentClass}>
            <form onSubmit={handlePasswordChange} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="currentPassword" className="text-xs">
                  Current Password
                </Label>
                <PasswordInput
                  id="currentPassword"
                  className="h-9 text-sm"
                  value={passwordData.currentPassword}
                  onChange={(e) =>
                    setPasswordData({ ...passwordData, currentPassword: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="newPassword" className="text-xs">
                  New Password
                </Label>
                <PasswordInput
                  id="newPassword"
                  className="h-9 text-sm"
                  value={passwordData.newPassword}
                  onChange={(e) =>
                    setPasswordData({ ...passwordData, newPassword: e.target.value })
                  }
                  required
                  showPolicy={true}
                />
                <p className="text-[0.65rem] text-muted-foreground sm:text-xs">
                  {getPasswordPolicyText()}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword" className="text-xs">
                  Confirm New Password
                </Label>
                <PasswordInput
                  id="confirmPassword"
                  className="h-9 text-sm"
                  value={passwordData.confirmPassword}
                  onChange={(e) =>
                    setPasswordData({ ...passwordData, confirmPassword: e.target.value })
                  }
                  required
                />
              </div>
              <Button type="submit" size="sm" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Changing...
                  </>
                ) : (
                  "Change Password"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <TenantAccountDangerZone />
    </div>
  );
}

