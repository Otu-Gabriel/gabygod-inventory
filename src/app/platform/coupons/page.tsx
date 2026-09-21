"use client";

import { useEffect, useState } from "react";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { PlatformPageHeader } from "../components/PlatformPageHeader";
import { PlatformListSkeleton } from "../components/PlatformSkeletons";
import {
  CouponFormDialog,
  type CouponRecord,
} from "./components/CouponFormDialog";
import { readApiError } from "@/lib/api-errors";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import { cn } from "@/lib/utils";

export default function PlatformCouponsPage() {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CouponRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    return fetch("/api/platform/coupons")
      .then((r) => r.json())
      .then((data) => {
        setCoupons(Array.isArray(data) ? data : []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditingCoupon(null);
    setFormOpen(true);
  };

  const openEdit = (coupon: CouponRecord) => {
    setEditingCoupon(coupon);
    setFormOpen(true);
  };

  const toggleSuspended = async (coupon: CouponRecord) => {
    setStatusUpdatingId(coupon.id);
    try {
      const res = await fetch(`/api/platform/coupons/${coupon.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !coupon.isActive }),
      });
      if (!res.ok) {
        toast.error(await readApiError(res, "Failed to update coupon"));
        return;
      }
      toast.success(coupon.isActive ? "Coupon suspended" : "Coupon activated");
      load();
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/platform/coupons/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error(await readApiError(res, "Failed to delete coupon"));
        return;
      }
      toast.success("Coupon deleted");
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Coupons"
        description="Discount codes and extra trial days for new tenant registrations."
      >
        <Button onClick={openCreate}>Add coupon</Button>
      </PlatformPageHeader>

      {loading ? (
        <PlatformListSkeleton rows={6} title="All coupons" />
      ) : (
        <Card className={dashboardSectionCardClass}>
          <CardHeader className={dashboardSectionCardHeaderPadding}>
            <CardTitle className="text-sm font-semibold">
              All coupons
              <span className="ml-2 font-normal text-muted-foreground">
                ({coupons.length})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent
            className={cn(
              dashboardSectionTableContentClass,
              "space-y-0 px-4 sm:px-6"
            )}
          >
            {coupons.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No coupons yet. Click &quot;Add coupon&quot; to create one.
              </p>
            ) : (
              coupons.map((c) => {
                const expired =
                  Boolean(c.expiresAt) && new Date(c.expiresAt!) < new Date();
                return (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm last:border-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{c.code}</span>
                        <Badge
                          variant={c.isActive && !expired ? "default" : "outline"}
                          className="text-xs"
                        >
                          {!c.isActive
                            ? "Suspended"
                            : expired
                              ? "Expired"
                              : "Active"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {c.discountPercent ? `${c.discountPercent}% off` : "No discount"}
                        {c.extraTrialDays ? ` · +${c.extraTrialDays} trial days` : ""}
                        {` · ${c.usedCount}${c.maxUses != null ? ` / ${c.maxUses}` : ""} uses`}
                        {c._count?.organizations
                          ? ` · ${c._count.organizations} tenant(s)`
                          : ""}
                        {c.description ? ` · ${c.description}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={statusUpdatingId === c.id}
                        onClick={() => toggleSuspended(c)}
                      >
                        {statusUpdatingId === c.id
                          ? "Updating…"
                          : c.isActive
                            ? "Suspend"
                            : "Activate"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Edit"
                        onClick={() => openEdit(c)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Delete"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(c)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      <CouponFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        coupon={editingCoupon}
        onSuccess={() => {
          void load();
        }}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete coupon</DialogTitle>
            <DialogDescription>
              {deleteTarget?._count?.organizations
                ? `"${deleteTarget.code}" was used by ${deleteTarget._count.organizations} tenant(s). Deleting unlinks it from those tenants. Past discounts stay applied.`
                : `Permanently delete "${deleteTarget?.code}"? This cannot be undone.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting…
                </>
              ) : (
                "Delete"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
