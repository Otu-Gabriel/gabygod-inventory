"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PlatformPageHeader } from "./components/PlatformPageHeader";
import {
  PlatformOverviewSkeleton,
  PlatformStatCard,
} from "./components/PlatformSkeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import { cn } from "@/lib/utils";

interface Stats {
  totalOrganizations: number;
  activeOrganizations: number;
  pendingPayment: number;
  trialing: number;
  totalUsers: number;
  recentOrganizations: Array<{
    id: string;
    name: string;
    subscriptionStatus: string;
    createdAt: string;
    _count: { users: number };
  }>;
}

const KPI_LABELS = [
  { key: "totalOrganizations" as const, label: "Total tenants" },
  { key: "activeOrganizations" as const, label: "Active" },
  { key: "pendingPayment" as const, label: "Pending payment" },
  { key: "trialing" as const, label: "On trial" },
  { key: "totalUsers" as const, label: "Total users" },
];

export default function PlatformDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/platform/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Overview"
        description="Platform-wide statistics and recent tenant activity."
      />

      {loading && !stats ? (
        <PlatformOverviewSkeleton />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {KPI_LABELS.map((item) => (
              <PlatformStatCard
                key={item.key}
                label={item.label}
                value={stats?.[item.key] ?? 0}
                loading={loading && !stats}
              />
            ))}
          </div>

          <Card className={dashboardSectionCardClass}>
            <CardHeader className={dashboardSectionCardHeaderPadding}>
              <CardTitle className="text-sm font-semibold">
                Recent registrations
              </CardTitle>
            </CardHeader>
            <CardContent
              className={cn(
                dashboardSectionTableContentClass,
                "space-y-0 px-4 sm:px-6"
              )}
            >
              {loading && !stats ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Refreshing…
                </p>
              ) : stats?.recentOrganizations.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No tenants registered yet.
                </p>
              ) : (
                stats?.recentOrganizations.map((org) => (
                  <div
                    key={org.id}
                    className="flex items-center justify-between border-b py-3 text-sm last:border-0"
                  >
                    <span className="font-medium">{org.name}</span>
                    <span className="text-muted-foreground text-right">
                      {org._count.users} users · {org.subscriptionStatus} ·{" "}
                      {new Date(org.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
