"use client";

import { useEffect, useState } from "react";
import { Loader2, Pencil, Trash2, Star } from "lucide-react";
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
import { PlanFormDialog, type PlanRecord } from "./components/PlanFormDialog";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { formatPlatformMoney, getCurrencyMeta } from "@/lib/platform-currency";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import { cn } from "@/lib/utils";

export default function PlatformPlansPage() {
  const { currency } = usePlatformSettings();
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlanRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const currencyMeta = getCurrencyMeta(currency);

  const load = () => {
    setLoading(true);
    return fetch("/api/platform/plans")
      .then((r) => r.json())
      .then(setPlans)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditingPlan(null);
    setFormOpen(true);
  };

  const openEdit = (plan: PlanRecord) => {
    setEditingPlan(plan);
    setFormOpen(true);
  };

  const handleFormSuccess = async () => {
    try {
      await load();
      toast.success(editingPlan ? "Plan updated" : "Plan created");
    } catch {
      toast.error("Failed to refresh plans");
    }
  };

  const setAsDefault = async (plan: PlanRecord) => {
    const res = await fetch(`/api/platform/plans/${plan.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault: true, isActive: true }),
    });
    if (res.ok) {
      toast.success(`${plan.name} is now the default plan`);
      load();
    } else {
      toast.error("Failed to set default plan");
    }
  };

  const toggleActive = async (plan: PlanRecord) => {
    const res = await fetch(`/api/platform/plans/${plan.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !plan.isActive }),
    });
    if (res.ok) {
      toast.success(plan.isActive ? "Plan deactivated" : "Plan activated");
      load();
    } else {
      toast.error("Failed to update plan status");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/platform/plans/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to delete plan");
        return;
      }
      if (data.deactivated) {
        toast.info(data.message);
      } else {
        toast.success("Plan deleted");
      }
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Subscription plans"
        description={`Create and manage plans. Platform currency: ${currencyMeta.label}.`}
      >
        <Button onClick={openCreate}>Add plan</Button>
      </PlatformPageHeader>

      {loading ? (
        <PlatformListSkeleton rows={5} title="All plans" />
      ) : (
        <Card className={dashboardSectionCardClass}>
          <CardHeader className={dashboardSectionCardHeaderPadding}>
            <CardTitle className="text-sm font-semibold">
              All plans
              <span className="ml-2 font-normal text-muted-foreground">
                ({plans.length})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent
            className={cn(
              dashboardSectionTableContentClass,
              "space-y-0 px-4 sm:px-6"
            )}
          >
            {plans.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No plans yet. Click &quot;Add plan&quot; to create one.
              </p>
            ) : (
              plans.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{p.name}</span>
                      {p.isDefault && (
                        <Badge variant="secondary" className="text-xs">
                          Default
                        </Badge>
                      )}
                      <Badge
                        variant={p.isActive ? "default" : "outline"}
                        className="text-xs"
                      >
                        {p.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {formatPlatformMoney(p.amount, p.currency)}/
                      {p.interval.toLowerCase()}
                      {p.description ? ` · ${p.description}` : ""}
                      {p._count?.organizations
                        ? ` · ${p._count.organizations} tenant(s)`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {!p.isDefault && p.isActive && (
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Set as default"
                        onClick={() => setAsDefault(p)}
                      >
                        <Star className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleActive(p)}
                    >
                      {p.isActive ? "Deactivate" : "Activate"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Edit"
                      onClick={() => openEdit(p)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Delete"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(p)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      <PlanFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        plan={editingPlan}
        defaultCurrency={currency}
        makeDefault={plans.length === 0}
        onSuccess={handleFormSuccess}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete plan</DialogTitle>
            <DialogDescription>
              {deleteTarget?._count?.organizations
                ? `"${deleteTarget.name}" is used by ${deleteTarget._count.organizations} tenant(s). It will be deactivated instead of deleted.`
                : `Permanently delete "${deleteTarget?.name}"? This cannot be undone.`}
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
                  Processing…
                </>
              ) : deleteTarget?._count?.organizations ? (
                "Deactivate"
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
