"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PlatformPageHeader } from "../components/PlatformPageHeader";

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

  const load = () => {
    fetch(`/api/platform/tenants?search=${encodeURIComponent(search)}`)
      .then((r) => r.json())
      .then(setTenants)
      .catch(console.error);
  };

  useEffect(() => {
    load();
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
        />
        <Button onClick={load}>Search</Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>All organizations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {tenants.map((t) => (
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
                variant={t.status === "SUSPENDED" ? "default" : "destructive"}
                size="sm"
                onClick={() => toggleSuspend(t.id, t.status)}
              >
                {t.status === "SUSPENDED" ? "Activate" : "Suspend"}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
