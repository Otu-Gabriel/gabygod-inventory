"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { PlatformPageHeader } from "../components/PlatformPageHeader";

interface Plan {
  id: string;
  name: string;
  amount: number;
  currency: string;
  interval: string;
  isDefault: boolean;
  isActive: boolean;
}

export default function PlatformPlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [interval, setInterval] = useState("MONTHLY");

  const load = () =>
    fetch("/api/platform/plans")
      .then((r) => r.json())
      .then(setPlans);

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    const res = await fetch("/api/platform/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        amount: Math.round(parseFloat(amount) * 100),
        interval,
        isDefault: plans.length === 0,
      }),
    });
    if (res.ok) {
      toast.success("Plan created");
      setName("");
      setAmount("");
      load();
    } else {
      toast.error("Failed to create plan");
    }
  };

  return (
    <div className="space-y-6">
      <PlatformPageHeader
        title="Subscription plans"
        description="Create and manage Paystack-backed subscription plans for tenants."
      />

      <Card>
        <CardHeader>
          <CardTitle>Create plan</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Amount (NGN)</Label>
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Interval</Label>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={interval}
              onChange={(e) => setInterval(e.target.value)}
            >
              <option value="MONTHLY">Monthly</option>
              <option value="YEARLY">Yearly</option>
            </select>
          </div>
          <Button onClick={create} className="sm:col-span-3 w-fit">
            Create plan
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Existing plans</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {plans.map((p) => (
            <div key={p.id} className="flex justify-between border-b py-2 text-sm">
              <span>
                {p.name} — {(p.amount / 100).toLocaleString()} {p.currency}/
                {p.interval.toLowerCase()}
                {p.isDefault && " (default)"}
              </span>
              <span className="text-muted-foreground">
                {p.isActive ? "Active" : "Inactive"}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
