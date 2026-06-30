"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface RegisterConfig {
  registrationOpen: boolean;
  registrationMode: string;
  trialDays: number;
  platformName: string;
  freeTierLimits: Record<string, unknown>;
  plans: Array<{
    id: string;
    name: string;
    amount: number;
    currency: string;
    interval: string;
    isDefault: boolean;
  }>;
}

export default function RegisterPage() {
  const router = useRouter();
  const [config, setConfig] = useState<RegisterConfig | null>(null);
  const [organizationName, setOrganizationName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [planId, setPlanId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/register")
      .then((r) => r.json())
      .then((data) => {
        setConfig(data);
        const defaultPlan = data.plans?.find((p: { isDefault: boolean }) => p.isDefault);
        if (defaultPlan) setPlanId(defaultPlan.id);
      })
      .catch(() => setError("Failed to load registration settings"));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName,
          ownerName,
          email,
          password,
          couponCode: couponCode || undefined,
          planId: planId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }

      if (data.requiresPayment && data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
        return;
      }

      router.push("/login?registered=1");
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!config) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!config.registrationOpen) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Registration closed</CardTitle>
            <CardDescription>
              New sign-ups are not available at this time.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/login">
              <Button className="w-full">Back to login</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const modeLabel =
    config.registrationMode === "FREE_TIER"
      ? "Free tier"
      : config.registrationMode === "FREE_TRIAL"
        ? `${config.trialDays}-day free trial`
        : "Pay before access";

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-primary/10 via-background to-cyan-500/10">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Create your business account</CardTitle>
          <CardDescription>
            {config.platformName} — <Badge variant="secondary">{modeLabel}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="organizationName">Business name</Label>
              <Input
                id="organizationName"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ownerName">Your full name</Label>
              <Input
                id="ownerName"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <PasswordInput
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {config.registrationMode === "PAY_BEFORE_ACCESS" && config.plans.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="plan">Subscription plan</Label>
                <select
                  id="plan"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  required
                >
                  {config.plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} — {(plan.amount / 100).toLocaleString()} {plan.currency}/{plan.interval.toLowerCase()}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="coupon">Coupon code (optional)</Label>
              <Input
                id="coupon"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              />
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating account..." : "Register"}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link href="/login" className="text-primary underline">
                Sign in
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
