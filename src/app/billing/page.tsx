"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { formatPlatformMoney } from "@/lib/platform-currency";

export default function BillingPage() {
  const { data: session } = useSession();
  const [info, setInfo] = useState<{
    subscriptionStatus: string;
    trialEndsAt: string | null;
    plan: { name: string; amount: number; currency: string } | null;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/billing")
      .then((r) => r.json())
      .then(setInfo)
      .catch(console.error);
  }, []);

  const payNow = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/billing", { method: "POST" });
      const data = await res.json();
      if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      }
    } finally {
      setLoading(false);
    }
  };

  const status = info?.subscriptionStatus ?? session?.user?.subscriptionStatus;

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Subscription & billing</CardTitle>
          <CardDescription>
            {session?.user?.organizationName ?? "Your organization"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p>
            Status:{" "}
            <span className="font-medium capitalize">
              {status?.toLowerCase().replace("_", " ") ?? "—"}
            </span>
          </p>
          {info?.trialEndsAt && (
            <p className="text-sm text-muted-foreground">
              Trial ends: {new Date(info.trialEndsAt).toLocaleDateString()}
            </p>
          )}
          {info?.plan && (
            <p className="text-sm">
              Plan: {info.plan.name} —{" "}
              {formatPlatformMoney(info.plan.amount, info.plan.currency)}
            </p>
          )}
          {(status === "PENDING_PAYMENT" ||
            status === "EXPIRED" ||
            status === "TRIALING") && (
            <Button onClick={payNow} disabled={loading} className="w-full">
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Redirecting…
                </>
              ) : (
                "Subscribe / Pay now"
              )}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
