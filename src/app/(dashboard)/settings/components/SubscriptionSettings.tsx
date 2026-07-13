"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SubscriptionBillingPanel } from "@/components/subscription/SubscriptionBillingPanel";
import { dashboardSectionCardClass } from "@/lib/dashboard-card";

interface SubscriptionSettingsProps {
  canChangePlan: boolean;
}

export function SubscriptionSettings({ canChangePlan }: SubscriptionSettingsProps) {
  return (
    <Card className={dashboardSectionCardClass}>
      <CardHeader>
        <CardTitle className="text-base">Subscription & billing</CardTitle>
        <CardDescription>
          {canChangePlan
            ? "View your current plan, upgrade, or switch to a different subscription."
            : "View your organization's subscription details."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SubscriptionBillingPanel layout="embedded" />
      </CardContent>
    </Card>
  );
}
