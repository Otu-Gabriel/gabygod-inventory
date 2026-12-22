"use client";

import { useEffect, useState } from "react";
import { signOutClearingBranch } from "@/lib/auth-client";
import { AlertTriangle, Loader2, Trash2, Building2 } from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  dashboardFormCardClass,
  dashboardFormCardContentClass,
  dashboardFormCardDescriptionClass,
  dashboardFormCardHeaderClass,
  dashboardFormCardTitleClass,
} from "@/lib/dashboard-card";

type Eligibility = {
  canDeleteAccount: boolean;
  canCloseOrganization: boolean;
  deleteAccountBlockReason: string | null;
  closeOrganizationBlockReason: string | null;
  organizationName: string | null;
  isOrganizationAdmin: boolean;
  memberCount: number;
  adminCount: number;
};

export function TenantAccountDangerZone() {
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [password, setPassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [orgConfirmation, setOrgConfirmation] = useState("");

  const loadEligibility = () => {
    setLoading(true);
    fetch("/api/settings/account")
      .then((r) => (r.ok ? r.json() : null))
      .then(setEligibility)
      .catch(() => setEligibility(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadEligibility();
  }, []);

  const resetDeleteForm = () => {
    setPassword("");
    setDeleteConfirmation("");
  };

  const resetCloseForm = () => {
    setPassword("");
    setOrgConfirmation("");
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/settings/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          confirmation: deleteConfirmation,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete account");
        return;
      }
      toast.success("Account deleted");
      setDeleteOpen(false);
      await signOutClearingBranch({ callbackUrl: "/login?accountDeleted=1" });
    } catch {
      toast.error("Could not delete account");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/settings/organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          confirmationName: orgConfirmation,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not close organization");
        return;
      }
      toast.success("Organization closed");
      setCloseOpen(false);
      await signOutClearingBranch({ callbackUrl: "/login?organizationClosed=1" });
    } catch {
      toast.error("Could not close organization");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Card className={dashboardFormCardClass}>
        <CardContent className="flex items-center justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (!eligibility) return null;

  return (
    <>
      <Card className="border-destructive/30">
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={`${dashboardFormCardTitleClass} flex items-center gap-2 text-destructive`}>
            <AlertTriangle className="h-4 w-4" />
            Danger zone
          </CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Irreversible actions for your personal account and organization.
          </CardDescription>
        </CardHeader>
        <CardContent className={`${dashboardFormCardContentClass} space-y-4`}>
          <div className="rounded-lg border border-border p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium">Delete my account</p>
                <p className="text-xs text-muted-foreground">
                  Remove your login and profile. Sales and audit history stay
                  with your organization as &quot;Deleted account&quot;.
                </p>
                {eligibility.deleteAccountBlockReason && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    {eligibility.deleteAccountBlockReason}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="shrink-0"
                disabled={!eligibility.canDeleteAccount}
                onClick={() => {
                  resetDeleteForm();
                  setDeleteOpen(true);
                }}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete account
              </Button>
            </div>
          </div>

          {eligibility.isOrganizationAdmin && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-destructive">
                    Close organization
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Permanently delete{" "}
                    <span className="font-medium text-foreground">
                      {eligibility.organizationName ?? "this organization"}
                    </span>
                    , all {eligibility.memberCount} member
                    {eligibility.memberCount === 1 ? "" : "s"}, products, sales,
                    and subscription data.
                  </p>
                  {eligibility.closeOrganizationBlockReason && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      {eligibility.closeOrganizationBlockReason}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="shrink-0"
                  disabled={!eligibility.canCloseOrganization}
                  onClick={() => {
                    resetCloseForm();
                    setCloseOpen(true);
                  }}
                >
                  <Building2 className="mr-2 h-4 w-4" />
                  Close organization
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              This removes your ability to sign in. Your organization and its
              business data are not deleted unless you close the organization
              separately.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDeleteAccount} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="delete-password">Password</Label>
              <PasswordInput
                id="delete-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="delete-confirm">
                Type <span className="font-mono font-semibold">DELETE</span> to
                confirm
              </Label>
              <Input
                id="delete-confirm"
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                required
                autoComplete="off"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting…
                  </>
                ) : (
                  "Delete my account"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close organization permanently?</DialogTitle>
            <DialogDescription>
              This deletes all users, inventory, sales, reports, and billing
              data for{" "}
              <span className="font-medium text-foreground">
                {eligibility.organizationName}
              </span>
              . This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCloseOrganization} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="close-password">Password</Label>
              <PasswordInput
                id="close-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="close-org-name">
                Type the organization name to confirm
              </Label>
              <Input
                id="close-org-name"
                value={orgConfirmation}
                onChange={(e) => setOrgConfirmation(e.target.value)}
                placeholder={eligibility.organizationName ?? ""}
                required
                autoComplete="off"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCloseOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Closing…
                  </>
                ) : (
                  "Close organization"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
