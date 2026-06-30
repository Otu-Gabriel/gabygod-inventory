"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PlatformPageHeader } from "./components/PlatformPageHeader";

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

export default function PlatformDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/platform/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(console.error);
  }, []);

  if (!stats) {
    return <p className="text-muted-foreground">Loading platform stats...</p>;
  }

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Overview"
        description="Platform-wide statistics and recent tenant activity."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Total tenants", value: stats.totalOrganizations },
          { label: "Active", value: stats.activeOrganizations },
          { label: "Pending payment", value: stats.pendingPayment },
          { label: "On trial", value: stats.trialing },
          { label: "Total users", value: stats.totalUsers },
        ].map((item) => (
          <Card key={item.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {item.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{item.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent registrations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {stats.recentOrganizations.map((org) => (
              <div
                key={org.id}
                className="flex items-center justify-between border-b py-2 text-sm last:border-0"
              >
                <span className="font-medium">{org.name}</span>
                <span className="text-muted-foreground">
                  {org._count.users} users · {org.subscriptionStatus} ·{" "}
                  {new Date(org.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
