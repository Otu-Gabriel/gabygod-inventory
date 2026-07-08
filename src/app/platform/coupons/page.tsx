"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { PlatformPageHeader } from "../components/PlatformPageHeader";
import { PlatformListSkeleton } from "../components/PlatformSkeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderPadding,
  dashboardSectionTableContentClass,
} from "@/lib/dashboard-card";
import { cn } from "@/lib/utils";

interface Coupon {
  id: string;
  code: string;
  discountPercent: number | null;
  extraTrialDays: number;
  usedCount: number;
  maxUses: number | null;
  isActive: boolean;
}

export default function PlatformCouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");
  const [extraTrialDays, setExtraTrialDays] = useState("0");

  const load = () =>
    fetch("/api/platform/coupons")
      .then((r) => r.json())
      .then(setCoupons)
      .catch(console.error)
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/platform/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          discountPercent: discountPercent ? Number(discountPercent) : null,
          extraTrialDays: Number(extraTrialDays) || 0,
        }),
      });
      if (res.ok) {
        toast.success("Coupon created");
        setCode("");
        setDiscountPercent("");
        load();
      } else {
        toast.error("Failed to create coupon");
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Coupons"
        description="Discount codes and extra trial days for new tenant registrations."
      />

      <Card>
        <CardHeader>
          <CardTitle>Create coupon</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label>Code</Label>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <div className="space-y-2">
            <Label>Discount %</Label>
            <Input
              type="number"
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Extra trial days</Label>
            <Input
              type="number"
              value={extraTrialDays}
              onChange={(e) => setExtraTrialDays(e.target.value)}
            />
          </div>
          <Button
            onClick={create}
            className="w-fit"
            disabled={creating || !code}
          >
            {creating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating…
              </>
            ) : (
              "Create coupon"
            )}
          </Button>
        </CardContent>
      </Card>

      {loading ? (
        <PlatformListSkeleton rows={6} title="Active coupons" />
      ) : (
        <Card className={dashboardSectionCardClass}>
          <CardHeader className={dashboardSectionCardHeaderPadding}>
            <CardTitle className="text-sm font-semibold">Active coupons</CardTitle>
          </CardHeader>
          <CardContent
            className={cn(
              dashboardSectionTableContentClass,
              "space-y-0 px-4 sm:px-6"
            )}
          >
            {coupons.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No coupons yet.
              </p>
            ) : (
              coupons.map((c) => (
                <div
                  key={c.id}
                  className="flex justify-between border-b py-3 text-sm last:border-0"
                >
                  <span>
                    {c.code}
                    {c.discountPercent ? ` — ${c.discountPercent}% off` : ""}
                    {c.extraTrialDays ? ` — +${c.extraTrialDays} trial days` : ""}
                  </span>
                  <span className="text-muted-foreground">
                    {c.usedCount}
                    {c.maxUses != null ? ` / ${c.maxUses}` : ""} uses
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
