"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  CreditCard,
  Gift,
  Loader2,
  Sparkles,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatPlatformMoney } from "@/lib/platform-currency";
import {
  getPasswordPolicyText,
  validatePassword,
  type PasswordValidationResult,
} from "@/lib/password-policy";
import {
  REGISTRATION_MODE_META,
  sortRegistrationModes,
  type RegistrationModeValue,
} from "@/lib/registration-modes";

interface RegisterConfig {
  registrationOpen: boolean;
  enabledRegistrationModes: string[];
  trialDays: number;
  platformName: string;
  currency: string;
  freeTierLimits: {
    maxUsers: number;
    maxProducts: number;
    maxEmployees: number;
  };
  plans: Array<{
    id: string;
    name: string;
    amount: number;
    currency: string;
    interval: string;
    isDefault: boolean;
  }>;
}

const MODE_STYLES: Record<
  RegistrationModeValue,
  {
    icon: typeof Gift;
    accent: string;
    selected: string;
    iconBg: string;
    iconColor: string;
    badge: string;
  }
> = {
  FREE_TIER: {
    icon: Gift,
    accent: "hover:border-emerald-500/40 hover:bg-emerald-500/[0.04]",
    selected:
      "border-emerald-500/70 bg-emerald-500/[0.08] ring-1 ring-emerald-500/25",
    iconBg: "bg-emerald-500/10",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  FREE_TRIAL: {
    icon: Timer,
    accent: "hover:border-amber-500/40 hover:bg-amber-500/[0.04]",
    selected:
      "border-amber-500/70 bg-amber-500/[0.08] ring-1 ring-amber-500/25",
    iconBg: "bg-amber-500/10",
    iconColor: "text-amber-600 dark:text-amber-400",
    badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  PAY_BEFORE_ACCESS: {
    icon: CreditCard,
    accent: "hover:border-primary/40 hover:bg-primary/[0.04]",
    selected: "border-primary/70 bg-primary/[0.08] ring-1 ring-primary/25",
    iconBg: "bg-primary/10",
    iconColor: "text-primary",
    badge: "bg-primary/15 text-primary",
  },
};

function RegisterBackground() {
  return (
    <>
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/[0.12] via-background to-cyan-500/[0.12] dark:from-primary/[0.18] dark:via-background dark:to-blue-900/30"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-1/4 top-0 h-[min(100vw,32rem)] w-[min(100vw,32rem)] rounded-full bg-primary/20 blur-3xl animate-pulse [animation-duration:5s]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-1/4 -right-1/4 h-[min(90vw,28rem)] w-[min(90vw,28rem)] rounded-full bg-cyan-500/15 blur-3xl dark:bg-cyan-400/10 animate-pulse [animation-delay:1.5s] [animation-duration:6s]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute left-1/2 top-1/3 h-64 w-64 -translate-x-1/2 rounded-full bg-violet-400/10 blur-2xl dark:bg-violet-500/5 motion-safe:animate-[login-float_8s_ease-in-out_infinite]"
        aria-hidden
      />
    </>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const [config, setConfig] = useState<RegisterConfig | null>(null);
  const [organizationName, setOrganizationName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordValidation, setPasswordValidation] =
    useState<PasswordValidationResult | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [registrationChoice, setRegistrationChoice] = useState<
    RegistrationModeValue | ""
  >("");
  const [planId, setPlanId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/register")
      .then((r) => r.json())
      .then((data: RegisterConfig) => {
        setConfig(data);
        const modes = sortRegistrationModes(
          data.enabledRegistrationModes ?? [],
        );
        if (modes.length === 1) {
          setRegistrationChoice(modes[0]);
        } else {
          setRegistrationChoice("");
        }
        const defaultPlan = data.plans?.find((p) => p.isDefault);
        if (defaultPlan) setPlanId(defaultPlan.id);
      })
      .catch(() => setError("Failed to load registration settings"));
  }, []);

  const enabledModes = useMemo(
    () => sortRegistrationModes(config?.enabledRegistrationModes ?? []),
    [config],
  );

  const showPlanPicker = useMemo(() => {
    if (!registrationChoice) return false;
    return (
      registrationChoice === "PAY_BEFORE_ACCESS" ||
      registrationChoice === "FREE_TRIAL"
    );
  }, [registrationChoice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const validation = validatePassword(password);
    if (!validation.isValid) {
      setPasswordValidation(validation);
      setError(validation.errors.join(". "));
      return;
    }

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
          registrationChoice: registrationChoice || undefined,
          planId: showPlanPicker ? planId || undefined : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const message =
          Array.isArray(data.details) && data.details.length > 0
            ? data.details.join(". ")
            : data.error || "Registration failed";
        setError(message);
        return;
      }

      if (data.requiresPayment && data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
        return;
      }

      router.push(
        `/verify-email?email=${encodeURIComponent(email)}&registered=1`,
      );
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!config) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden">
        <RegisterBackground />
        <div className="relative z-10 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading registration…
        </div>
      </div>
    );
  }

  if (!config.registrationOpen) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
        <RegisterBackground />
        <Card className="relative z-10 w-full max-w-md border-border/60 bg-card/90 shadow-2xl shadow-primary/5 backdrop-blur-md">
          <CardHeader className="space-y-3 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-muted/80">
              <Building2 className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="space-y-1">
              <h1 className="text-base font-semibold">Registration closed</h1>
              <CardDescription className="text-xs">
                New sign-ups are not available at this time.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Link href="/login">
              <Button size="sm" className="w-full">
                Back to login
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const passwordReady =
    password.length > 0 && (passwordValidation?.isValid ?? false);

  const submitLabel =
    registrationChoice === "PAY_BEFORE_ACCESS"
      ? "Continue to payment"
      : "Create account";

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 py-8">
      <RegisterBackground />

      <Card
        className={cn(
          "relative z-10 w-full max-w-lg border-border/60 bg-card/90 shadow-2xl shadow-primary/5 backdrop-blur-md",
          "animate-in fade-in zoom-in-95 slide-in-from-bottom-3 duration-700",
        )}
      >
        <CardHeader className="space-y-4 pb-2 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border/50 bg-gradient-to-br from-primary/10 to-violet-500/10 p-0.5 shadow-inner">
            <div className="flex h-full w-full items-center justify-center rounded-[0.85rem] bg-card">
              <Sparkles className="h-6 w-6 text-primary" aria-hidden />
            </div>
          </div>

          <div className="space-y-1 px-1">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Get started with
            </p>
            <h1
              className={cn(
                "text-balance text-base font-semibold leading-tight tracking-tight sm:text-lg",
                "bg-gradient-to-r from-primary via-violet-500 to-cyan-600 bg-clip-text text-transparent",
                "dark:from-primary dark:via-violet-400 dark:to-cyan-300",
              )}
            >
              {config.platformName}
            </h1>
          </div>
          <CardDescription className="text-xs">
            Create your business account in a few steps
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-2">
          <form onSubmit={handleSubmit} className="space-y-5">
            {enabledModes.length > 0 ? (
              <div className="space-y-2.5">
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Choose your plan
                </p>
                <div className="grid gap-2">
                  {enabledModes.map((mode) => {
                    const meta = REGISTRATION_MODE_META[mode];
                    const style = MODE_STYLES[mode];
                    const Icon = style.icon;
                    const selected = registrationChoice === mode;
                    const description =
                      mode === "FREE_TRIAL"
                        ? `${config.trialDays}-day trial, then subscribe`
                        : mode === "FREE_TIER"
                          ? `${config.freeTierLimits.maxUsers} users · ${config.freeTierLimits.maxProducts} products`
                          : meta.description;

                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setRegistrationChoice(mode)}
                        className={cn(
                          "group flex w-full items-start gap-3 rounded-xl border border-border/70 p-3 text-left transition-all duration-200",
                          style.accent,
                          selected && style.selected,
                        )}
                      >
                        <div
                          className={cn(
                            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                            style.iconBg,
                          )}
                        >
                          <Icon className={cn("h-4 w-4", style.iconColor)} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground">
                              {meta.title}
                            </span>
                            {selected && (
                              <span
                                className={cn(
                                  "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[0.6rem] font-medium",
                                  style.badge,
                                )}
                              >
                                <Check className="h-2.5 w-2.5" />
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="text-[0.7rem] leading-relaxed text-muted-foreground">
                            {description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-amber-500/30 bg-amber-500/[0.06] p-3 text-xs text-amber-800 dark:text-amber-200">
                No registration options are currently available. Please contact
                support.
              </p>
            )}

            {showPlanPicker && config.plans.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-primary/20 bg-primary/[0.03] p-3">
                <Label
                  htmlFor="plan"
                  className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
                >
                  Subscription plan
                </Label>
                <select
                  id="plan"
                  aria-label="Subscription plan"
                  className="flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs"
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  required
                >
                  {config.plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} —{" "}
                      {formatPlatformMoney(plan.amount, plan.currency)}/
                      {plan.interval.toLowerCase()}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Account details
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="organizationName" className="text-xs">
                    Business name
                  </Label>
                  <Input
                    id="organizationName"
                    className="h-9 text-sm"
                    placeholder="Acme Retail Ltd"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ownerName" className="text-xs">
                    Your full name
                  </Label>
                  <Input
                    id="ownerName"
                    className="h-9 text-sm"
                    placeholder="Jane Doe"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs">
                    Email
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    className="h-9 text-sm"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="password" className="text-xs">
                    Password
                  </Label>
                  <PasswordInput
                    id="password"
                    className="h-9 text-sm"
                    placeholder="Create a strong password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onValidationChange={setPasswordValidation}
                    showPolicy
                    required
                  />
                  <p className="text-[0.65rem] leading-relaxed text-muted-foreground">
                    {getPasswordPolicyText()}
                  </p>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="coupon" className="text-xs">
                    Coupon code{" "}
                    <span className="font-normal text-muted-foreground">
                      (optional)
                    </span>
                  </Label>
                  <Input
                    id="coupon"
                    className="h-9 text-sm uppercase tracking-wide"
                    placeholder="SAVE20"
                    value={couponCode}
                    onChange={(e) =>
                      setCouponCode(e.target.value.toUpperCase())
                    }
                  />
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                {error}
              </div>
            )}

            <Button
              type="submit"
              size="sm"
              className="h-10 w-full bg-gradient-to-r from-primary to-violet-600 text-sm font-medium shadow-md shadow-primary/20 hover:from-primary/90 hover:to-violet-600/90"
              disabled={
                loading ||
                enabledModes.length === 0 ||
                !organizationName ||
                !ownerName ||
                !email ||
                !password ||
                !passwordReady ||
                (enabledModes.length > 1 && !registrationChoice) ||
                (showPlanPicker && !planId)
              }
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating account…
                </>
              ) : (
                submitLabel
              )}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                Sign in
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
