"use client";

import { useEffect, useState } from "react";
import { signOutClearingBranch } from "@/lib/auth-client";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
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

type Eligibility = {
  canDeleteAccount: boolean;
  deleteAccountBlockReason: string | null;
  platformAdminCount: number;
};

export function PlatformAccountDangerZone() {
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    fetch("/api/platform/account/delete")
      .then((r) => (r.ok ? r.json() : null))
      .then(setEligibility)
      .catch(() => setEligibility(null))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/platform/account/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmation }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete account");
        return;
      }
      toast.success("Platform admin account deleted");
      setOpen(false);
      await signOutClearingBranch({ callbackUrl: "/login?accountDeleted=1" });
    } catch {
      toast.error("Could not delete account");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Card className="border-destructive/30">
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
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-4 w-4" />
            Danger zone
          </CardTitle>
          <CardDescription>
            Delete your platform administrator login. Tenants, plans, and
            platform settings are not affected.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium">Delete platform admin account</p>
              <p className="text-xs text-muted-foreground">
                {eligibility.platformAdminCount} platform administrator
                {eligibility.platformAdminCount === 1 ? "" : "s"} currently
                exist.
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
                setPassword("");
                setConfirmation("");
                setOpen(true);
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete account
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete platform admin account?</DialogTitle>
            <DialogDescription>
              You will lose access to the platform dashboard. Customer
              organizations and their data will remain unchanged.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDelete} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="platform-delete-password">Password</Label>
              <PasswordInput
                id="platform-delete-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="platform-delete-confirm">
                Type <span className="font-mono font-semibold">DELETE</span> to
                confirm
              </Label>
              <Input
                id="platform-delete-confirm"
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                required
                autoComplete="off"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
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
                  "Delete account"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
