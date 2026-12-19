"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, Loader2, Star } from "lucide-react";
import { applyCouponDiscount } from "@/lib/coupon-discount";
import { formatPlatformMoney } from "@/lib/platform-currency";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type AppliedCoupon = {
  code: string;
  discountPercent: number | null;
  discountAmount: number | null;
};

export interface BillingPlan {
  id: string;
  name: string;
  description: string | null;
  amount: number;
  currency: string;
  interval: string;
  isDefault: boolean;
  maxUsers: number | null;
  maxProducts: number | null;
  maxEmployees: number | null;
  allowExports: boolean;
  allowReports: boolean;
  allowInstallments: boolean;
  allowAuditLogs: boolean;
}

export interface BillingInfo {
  subscriptionStatus: string;
  trialEndsAt: string | null;
  subscriptionEndsAt: string | null;
  endLabel: string;
  daysRemaining: number | null;
  plan: BillingPlan | null;
  limits: unknown;
  onboardingModeAtSignup: string;
  plans: BillingPlan[];
  canChangePlan: boolean;
  needsPayment: boolean;
  isFreeTier: boolean;
  organizationName: string | null;
  activeBranchCount?: number;
}

function formatLimit(value: number | null, label: string) {
  if (value == null) return `Unlimited ${label}`;
  return `Up to ${value} ${label}`;
}

function planFeatures(plan: BillingPlan) {
  return [
    formatLimit(plan.maxUsers, "users"),
    formatLimit(plan.maxProducts, "products"),
    formatLimit(plan.maxEmployees, "employees"),
    plan.allowExports ? "Data exports" : null,
    plan.allowReports ? "Reports" : null,
    plan.allowInstallments ? "Installments" : null,
    plan.allowAuditLogs ? "Audit logs" : null,
  ].filter(Boolean) as string[];
}

function formatStatus(status: string | null | undefined) {
  if (!status) return "—";
  return status.toLowerCase().replace(/_/g, " ");
}

interface SubscriptionBillingPanelProps {
  layout?: "page" | "embedded";
}

export function SubscriptionBillingPanel({
  layout = "page",
}: SubscriptionBillingPanelProps) {
  const { data: session } = useSession();
  const [info, setInfo] = useState<BillingInfo | null>(null);
  const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);
  const [showCouponField, setShowCouponField] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(
    null
  );

  const load = () => {
    setFetching(true);
    return fetch("/api/billing")
      .then((r) => r.json())
      .then(setInfo)
      .catch(console.error)
      .finally(() => setFetching(false));
  };

  useEffect(() => {
    load();
  }, []);

  const checkCoupon = async (code: string): Promise<AppliedCoupon | null> => {
    const trimmed = code.trim();
    if (!trimmed) {
      setAppliedCoupon(null);
      setCouponError(null);
      return null;
    }
    setCouponChecking(true);
    try {
      const res = await fetch(
        `/api/billing/coupon?code=${encodeURIComponent(trimmed)}`
      );
      const data = (await res.json()) as {
        valid?: boolean;
        empty?: boolean;
        error?: string;
        code?: string;
        discountPercent?: number | null;
        discountAmount?: number | null;
      };
      if (!res.ok || data.valid === false) {
        setAppliedCoupon(null);
        setCouponError(data.error ?? "This coupon code is not valid.");
        return null;
      }
      if (data.empty) {
        setAppliedCoupon(null);
        setCouponError(null);
        return null;
      }
      const applied: AppliedCoupon = {
        code: data.code ?? trimmed.toUpperCase(),
        discountPercent: data.discountPercent ?? null,
        discountAmount: data.discountAmount ?? null,
      };
      setCouponError(null);
      setAppliedCoupon(applied);
      return applied;
    } catch {
      setAppliedCoupon(null);
      setCouponError("Unable to check this coupon right now.");
      return null;
    } finally {
      setCouponChecking(false);
    }
  };

  const checkout = async (planId: string) => {
    if (couponError) {
      toast.error(couponError);
      return;
    }
    let coupon = appliedCoupon;
    if (showCouponField && couponCode.trim()) {
      coupon = await checkCoupon(couponCode);
      if (!coupon) {
        return;
      }
    }
    setLoadingPlanId(planId);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          ...(coupon?.code ? { couponCode: coupon.code } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Unable to start checkout");
        if (typeof data.error === "string" && /coupon/i.test(data.error)) {
          setCouponError(data.error);
          setAppliedCoupon(null);
        }
        return;
      }
      if (data.paid && data.reference) {
        const params = new URLSearchParams({ reference: data.reference });
        if (typeof data.token === "string" && data.token) {
          params.set("token", data.token);
        }
        window.location.href = `/billing/complete?${params.toString()}`;
        return;
      }
      if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      }
    } finally {
      setLoadingPlanId(null);
    }
  };

  const status = info?.subscriptionStatus ?? session?.user?.subscriptionStatus;
  const currentPlanId = info?.plan?.id ?? null;
  const isFreeTier = info?.isFreeTier ?? false;
  const endDate = info?.subscriptionEndsAt ?? info?.trialEndsAt ?? null;
  const endLabel = info?.endLabel ?? "Renews";
  const daysRemaining = info?.daysRemaining ?? null;

  const content = (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Status</span>
          <Badge variant="secondary" className="capitalize">
            {formatStatus(status)}
          </Badge>
          {(info?.activeBranchCount ?? 0) > 0 ? (
            <Badge variant="outline">
              {info!.activeBranchCount} active branch
              {info!.activeBranchCount === 1 ? "" : "es"}
            </Badge>
          ) : null}
        </div>
        {(info?.activeBranchCount ?? 0) > 1 ? (
          <p className="text-sm text-muted-foreground">
            One subscription covers every branch in your organization.
          </p>
        ) : null}
        {endDate ? (
          <div
            className={cn(
              "rounded-lg border px-4 py-3 text-sm",
              daysRemaining != null && daysRemaining <= 7 && daysRemaining >= 0
                ? "border-amber-500/40 bg-amber-500/10"
                : daysRemaining != null && daysRemaining < 0
                  ? "border-destructive/40 bg-destructive/10"
                  : "border-border bg-muted/30"
            )}
          >
            <p className="font-medium text-foreground">
              {endLabel}:{" "}
              {new Date(endDate).toLocaleDateString(undefined, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
            {daysRemaining != null && (
              <p className="mt-1 text-muted-foreground">
                {daysRemaining < 0
                  ? "This period has ended. Renew to restore full access."
                  : daysRemaining === 0
                    ? "Ends today"
                    : daysRemaining === 1
                      ? "1 day remaining"
                      : `${daysRemaining} days remaining`}
              </p>
            )}
          </div>
        ) : isFreeTier ? (
          <p className="text-sm text-muted-foreground">
            You are on the free tier with no subscription expiry.
          </p>
        ) : null}
        {isFreeTier && endDate == null && (
          <p className="text-sm text-muted-foreground">
            Choose a paid plan below to unlock more features.
          </p>
        )}
        {!info?.canChangePlan && (info?.plans?.length ?? 0) > 0 && (
          <p className="text-sm text-muted-foreground">
            Contact your organization admin to change the subscription plan.
          </p>
        )}
        {info?.canChangePlan && (
          <div className="pt-1">
            {!showCouponField ? (
              <button
                type="button"
                className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                onClick={() => setShowCouponField(true)}
              >
                Have a coupon code?
              </button>
            ) : (
              <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="billing-coupon" className="text-xs">
                    Coupon code
                  </Label>
                  <button
                    type="button"
                    className="text-[0.65rem] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    onClick={() => {
                      setShowCouponField(false);
                      setCouponCode("");
                      setCouponError(null);
                      setAppliedCoupon(null);
                    }}
                  >
                    Remove
                  </button>
                </div>
                <Input
                  id="billing-coupon"
                  className="h-9 text-sm uppercase tracking-wide"
                  placeholder="SAVE20"
                  value={couponCode}
                  aria-invalid={Boolean(couponError)}
                  onChange={(e) => {
                    setCouponCode(e.target.value.toUpperCase());
                    setCouponError(null);
                    setAppliedCoupon(null);
                  }}
                  onBlur={() => {
                    void checkCoupon(couponCode);
                  }}
                />
                {couponChecking ? (
                  <p className="text-[0.65rem] text-muted-foreground">
                    Checking coupon…
                  </p>
                ) : couponError ? (
                  <p className="text-xs text-destructive" role="alert">
                    {couponError}
                  </p>
                ) : appliedCoupon ? (
                  <p className="text-[0.65rem] text-muted-foreground">
                    {appliedCoupon.discountPercent
                      ? `${appliedCoupon.discountPercent}% off this checkout only.`
                      : "Discount applied to this checkout only."}
                  </p>
                ) : null}
                
                {/* TODO: Add coupon explanation */}
              </div>
            )}
          </div>
        )}
      </div>

      {fetching ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : info?.plans.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No subscription plans are available. Please contact support.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {info?.plans.map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const isUpgrade =
              currentPlanId != null && plan.amount > (info?.plan?.amount ?? 0);
            const isDowngrade =
              currentPlanId != null && plan.amount < (info?.plan?.amount ?? 0);
            const canCheckout =
              info?.canChangePlan &&
              (info.needsPayment ||
                (!isCurrent && (status === "ACTIVE" || isFreeTier)));

            let actionLabel = "Select plan";
            if (info?.needsPayment && isCurrent) actionLabel = "Pay now";
            else if (isCurrent) actionLabel = "Current plan";
            else if (isUpgrade) actionLabel = "Upgrade";
            else if (isDowngrade) actionLabel = "Switch plan";
            else if (isFreeTier) actionLabel = "Subscribe";

            return (
              <Card
                key={plan.id}
                className={cn(
                  "relative flex flex-col",
                  isCurrent && "border-primary ring-1 ring-primary/20"
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{plan.name}</CardTitle>
                      {plan.description && (
                        <CardDescription className="mt-1">
                          {plan.description}
                        </CardDescription>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {isCurrent && (
                        <Badge variant="default" className="text-xs">
                          Current
                        </Badge>
                      )}
                      {plan.isDefault && !isCurrent && (
                        <Badge variant="outline" className="gap-1 text-xs">
                          <Star className="h-3 w-3" />
                          Popular
                        </Badge>
                      )}
                    </div>
                  </div>
                  {(() => {
                    const due = applyCouponDiscount(plan.amount, appliedCoupon);
                    const discounted = appliedCoupon != null && due !== plan.amount;
                    return (
                      <p className="pt-2 text-2xl font-semibold tracking-tight">
                        {discounted ? (
                          <>
                            <span className="mr-2 text-base font-normal text-muted-foreground line-through">
                              {formatPlatformMoney(plan.amount, plan.currency)}
                            </span>
                            {formatPlatformMoney(due, plan.currency)}
                          </>
                        ) : (
                          formatPlatformMoney(plan.amount, plan.currency)
                        )}
                        <span className="text-sm font-normal text-muted-foreground">
                          /{plan.interval.toLowerCase()}
                        </span>
                      </p>
                    );
                  })()}
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-4">
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    {planFeatures(plan).map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {info?.canChangePlan && (
                    <Button
                      className="mt-auto w-full"
                      variant={isCurrent ? "outline" : "default"}
                      disabled={
                        !canCheckout ||
                        loadingPlanId !== null ||
                        couponChecking ||
                        Boolean(couponError)
                      }
                      onClick={() => checkout(plan.id)}
                    >
                      {loadingPlanId === plan.id ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Redirecting…
                        </>
                      ) : (
                        actionLabel
                      )}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );

  if (layout === "embedded") {
    return content;
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-4xl">
        <CardHeader>
          <CardTitle>Subscription & billing</CardTitle>
          <CardDescription>
            {info?.organizationName ??
              session?.user?.organizationName ??
              "Your organization"}
          </CardDescription>
        </CardHeader>
        <CardContent>{content}</CardContent>
      </Card>
    </div>
  );
}
