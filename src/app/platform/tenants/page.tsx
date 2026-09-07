"use client";

import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PlatformPageHeader } from "../components/PlatformPageHeader";
import { PlatformListSkeleton } from "../components/PlatformSkeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import {
  formatRelativeTime,
  formatSubscriptionStatus,
} from "@/lib/platform-tenant-summary";

interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: string;
  subscriptionStatus: string;
  signupTypeLabel: string;
  planLabel: string;
  expiresAt: string | null;
  expiresLabel: string;
  lastActiveAt: string | null;
  lastPaidAt: string | null;
  createdAt: string;
  owner: {
    name: string;
    email: string;
    emailVerified: boolean;
  } | null;
  _count: { users: number; products: number; sales: number };
}

function subscriptionBadgeVariant(
  status: string
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "ACTIVE":
      return "default";
    case "TRIALING":
      return "secondary";
    case "PENDING_PAYMENT":
    case "PAST_DUE":
      return "outline";
    case "EXPIRED":
    case "CANCELLED":
      return "destructive";
    default:
      return "outline";
  }
}

function isExpiredDate(value: string | null): boolean {
  if (!value) return false;
  return new Date(value).getTime() < Date.now();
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
    toast.success(
      status === "SUSPENDED" ? "Tenant suspended" : "Tenant activated"
    );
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
        description="Operational view of every organization: billing status, owner contact, and last activity. Customer and sale details stay inside each tenant."
      />

      <div className="flex gap-2">
        <Input
          placeholder="Search by org name, slug, or owner email…"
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
              "px-0 sm:px-0"
            )}
          >
            {tenants.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-6">
                No tenants found.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[180px] pl-4 sm:pl-6">
                        Organization
                      </TableHead>
                      <TableHead className="min-w-[200px]">Owner</TableHead>
                      <TableHead className="min-w-[120px]">Plan</TableHead>
                      <TableHead className="min-w-[130px]">
                        Subscription
                      </TableHead>
                      <TableHead className="min-w-[140px]">
                        Expires / renews
                      </TableHead>
                      <TableHead className="min-w-[140px]">
                        Last active
                      </TableHead>
                      <TableHead className="min-w-[110px]">Joined</TableHead>
                      <TableHead className="min-w-[150px]">Usage</TableHead>
                      <TableHead className="min-w-[120px] pr-4 text-right sm:pr-6">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tenants.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="pl-4 sm:pl-6">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium">{t.name}</span>
                              {t.status === "SUSPENDED" && (
                                <Badge variant="destructive">Suspended</Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {t.slug} · {t.signupTypeLabel}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          {t.owner ? (
                            <div className="space-y-1">
                              <p className="font-medium">{t.owner.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {t.owner.email}
                              </p>
                              {!t.owner.emailVerified && (
                                <Badge variant="outline" className="text-[10px]">
                                  Email unverified
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>{t.planLabel}</TableCell>
                        <TableCell>
                          <Badge variant={subscriptionBadgeVariant(t.subscriptionStatus)}>
                            {formatSubscriptionStatus(t.subscriptionStatus)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {t.expiresAt ? (
                            <div className="space-y-0.5">
                              <p
                                className={cn(
                                  "text-sm",
                                  isExpiredDate(t.expiresAt) &&
                                    "font-medium text-destructive"
                                )}
                              >
                                {formatDate(t.expiresAt)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {t.expiresLabel}
                              </p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">
                              {t.expiresLabel}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-0.5">
                            <p className="text-sm">
                              {formatRelativeTime(t.lastActiveAt)}
                            </p>
                            {t.lastActiveAt && (
                              <p className="text-xs text-muted-foreground">
                                {formatDateTime(t.lastActiveAt)}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">
                            {formatDate(t.createdAt)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm tabular-nums">
                            {t._count.users} users
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {t._count.products} products · {t._count.sales} sales
                          </p>
                          {t.lastPaidAt && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Last paid {formatDate(t.lastPaidAt)}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="pr-4 text-right sm:pr-6">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant={
                                t.status === "SUSPENDED"
                                  ? "default"
                                  : "destructive"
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
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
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
