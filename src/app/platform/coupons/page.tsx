"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { PlatformPageHeader } from "../components/PlatformPageHeader";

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
  const [code, setCode] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");
  const [extraTrialDays, setExtraTrialDays] = useState("0");

  const load = () =>
    fetch("/api/platform/coupons")
      .then((r) => r.json())
      .then(setCoupons);

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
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
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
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
          <Button onClick={create} className="w-fit">
            Create coupon
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active coupons</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {coupons.map((c) => (
            <div key={c.id} className="flex justify-between border-b py-2 text-sm">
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
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
