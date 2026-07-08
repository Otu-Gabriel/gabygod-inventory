"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
    await fetch("/api/platform/tenants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: id, status }),
    });
    load();
  };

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
                    </p>
                  </div>
                  <Button
                    variant={
                      t.status === "SUSPENDED" ? "default" : "destructive"
                    }
                    size="sm"
                    onClick={() => toggleSuspend(t.id, t.status)}
                  >
                    {t.status === "SUSPENDED" ? "Activate" : "Suspend"}
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
