"use client";

import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PlatformPageHeader } from "../components/PlatformPageHeader";
import { PlatformListSkeleton } from "../components/PlatformSkeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import { cn } from "@/lib/utils";

interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: string;
  subscriptionStatus: string;
  createdAt: string;
  _count: { users: number; products: number; sales: number };
}

export default function PlatformTenantsPage() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Tenant | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = (query = search) => {
    setSearching(true);
    return fetch(`/api/platform/tenants?search=${encodeURIComponent(query)}`)
      .then((r) => r.json())
      .then(setTenants)
      .catch(console.error)
      .finally(() => {
        setSearching(false);
        setLoading(false);
      });
  };

  useEffect(() => {
    load("");
  }, []);

  const toggleSuspend = async (id: string, current: string) => {
    const status = current === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    const res = await fetch("/api/platform/tenants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: id, status }),
    });
    if (!res.ok) {
      const data = await res.json();
      toast.error(data.error ?? "Failed to update tenant");
      return;
    }
    toast.success(status === "SUSPENDED" ? "Tenant suspended" : "Tenant activated");
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/platform/tenants/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete tenant");
        return;
      }
      toast.success(`"${deleteTarget.name}" was deleted`);
      setDeleteTarget(null);
      load();
    } catch {
      toast.error("Failed to delete tenant");
    } finally {
      setDeleting(false);
    }
  };

  const isProtectedTenant = (slug: string) => slug === "default-organization";

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Tenants"
        description="View and manage all registered organizations on the platform."
      />

      <div className="flex gap-2">
        <Input
          placeholder="Search tenants..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load()}
        />
        <Button onClick={() => load()} disabled={searching}>
          {searching ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            "Search"
          )}
        </Button>
      </div>

      {loading ? (
        <PlatformListSkeleton rows={8} title="All organizations" />
      ) : (
        <Card className={dashboardSectionCardClass}>
          <CardHeader className={dashboardSectionCardHeaderPadding}>
            <CardTitle className="text-sm font-semibold">
              All organizations
              <span className="ml-2 font-normal text-muted-foreground">
                ({tenants.length})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent
            className={cn(
              dashboardSectionTableContentClass,
              "space-y-0 px-4 sm:px-6"
            )}
          >
            {tenants.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No tenants found.
              </p>
            ) : (
              tenants.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b py-3 text-sm last:border-0"
                >
                  <div>
                    <p className="font-medium">{t.name}</p>
                    <p className="text-muted-foreground">
                      {t._count.users} users · {t._count.products} products ·{" "}
                      {t._count.sales} sales · {t.subscriptionStatus}
                      {t.status === "SUSPENDED" ? " · suspended" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant={
                        t.status === "SUSPENDED" ? "default" : "destructive"
                      }
                      size="sm"
                      onClick={() => toggleSuspend(t.id, t.status)}
                    >
                      {t.status === "SUSPENDED" ? "Activate" : "Suspend"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title={
                        isProtectedTenant(t.slug)
                          ? "Protected organization"
                          : "Delete tenant"
                      }
                      className="text-destructive hover:text-destructive"
                      disabled={isProtectedTenant(t.slug)}
                      onClick={() => setDeleteTarget(t)}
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

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete tenant</DialogTitle>
            <DialogDescription>
              Permanently delete &quot;{deleteTarget?.name}&quot; and all of its
              data? This removes {deleteTarget?._count.users ?? 0} user(s),{" "}
              {deleteTarget?._count.products ?? 0} product(s), and{" "}
              {deleteTarget?._count.sales ?? 0} sale(s). This cannot be undone.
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
                "Delete permanently"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
