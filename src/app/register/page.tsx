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

type FieldErrors = Partial<
  Record<
    | "registrationChoice"
    | "planId"
    | "organizationName"
    | "ownerName"
    | "email"
    | "password"
    | "confirmPassword"
    | "coupon",
    string
  >
>;

function fieldErrorClass(hasError: boolean) {
  return hasError
    ? "border-destructive focus-visible:ring-destructive aria-invalid:border-destructive"
    : "";
}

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
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordValidation, setPasswordValidation] =
    useState<PasswordValidationResult | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [showCouponField, setShowCouponField] = useState(false);
  const [couponChecking, setCouponChecking] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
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

  const validateForm = (): FieldErrors => {
    const errors: FieldErrors = {};

    if (enabledModes.length > 1 && !registrationChoice) {
      errors.registrationChoice = "Please choose how you would like to register";
    }

    if (showPlanPicker && !planId) {
      errors.planId = "Please select a subscription plan";
    }

    if (!organizationName.trim()) {
      errors.organizationName = "Business name is required";
    }

    if (!ownerName.trim()) {
      errors.ownerName = "Your full name is required";
    }

    if (!email.trim()) {
      errors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address";
    }

    const validation = validatePassword(password);
    if (!password) {
      errors.password = "Password is required";
    } else if (!validation.isValid) {
      errors.password = validation.errors[0] ?? "Password does not meet requirements";
    }

    if (!confirmPassword) {
      errors.confirmPassword = "Please confirm your password";
    } else if (password !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match";
    }

    return errors;
  };

  const checkCoupon = async (code: string): Promise<string | null> => {
    if (!code.trim()) return null;
    setCouponChecking(true);
    try {
      const res = await fetch(
        `/api/register/coupon?code=${encodeURIComponent(code.trim())}`
      );
      const data = await res.json();
      if (!res.ok || data.valid === false) {
        return (
          data.error ||
          "This coupon code is not valid. Remove it to continue without a coupon, or enter a correct code."
        );
      }
      return null;
    } catch {
      return "Unable to check this coupon right now.";
    } finally {
      setCouponChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.password && password) {
        setPasswordValidation(validatePassword(password));
      }
      setError("Please fix the highlighted fields above.");
      return;
    }

    if (showCouponField && couponCode.trim()) {
      const couponMessage = await checkCoupon(couponCode);
      if (couponMessage) {
        setFieldErrors({ coupon: couponMessage });
        setShowCouponField(true);
        setError("Please fix the highlighted fields above.");
        return;
      }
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
        if (data.error?.toLowerCase().includes("coupon")) {
          setShowCouponField(true);
          setFieldErrors((prev) => ({ ...prev, coupon: message }));
        }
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

  const submitLabel =
    registrationChoice === "PAY_BEFORE_ACCESS"
      ? "Continue to payment"
      : "Create account";

  const clearFieldError = (field: keyof FieldErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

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
              <div
                className={cn(
                  "space-y-2.5 rounded-xl",
                  fieldErrors.registrationChoice &&
                    "ring-1 ring-destructive/40 p-2 -m-2"
                )}
              >
                <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Choose your plan
                </p>
                {fieldErrors.registrationChoice && (
                  <p className="text-xs text-destructive" role="alert">
                    {fieldErrors.registrationChoice}
                  </p>
                )}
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
                        onClick={() => {
                          setRegistrationChoice(mode);
                          clearFieldError("registrationChoice");
                        }}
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
              <div
                className={cn(
                  "space-y-1.5 rounded-xl border border-primary/20 bg-primary/[0.03] p-3",
                  fieldErrors.planId && "border-destructive ring-1 ring-destructive/30"
                )}
              >
                <Label
                  htmlFor="plan"
                  className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
                >
                  Subscription plan
                </Label>
                <select
                  id="plan"
                  aria-label="Subscription plan"
                  aria-invalid={Boolean(fieldErrors.planId)}
                  className={cn(
                    "flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs",
                    fieldErrorClass(Boolean(fieldErrors.planId))
                  )}
                  value={planId}
                  onChange={(e) => {
                    setPlanId(e.target.value);
                    clearFieldError("planId");
                  }}
                >
                  {config.plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} —{" "}
                      {formatPlatformMoney(plan.amount, plan.currency)}/
                      {plan.interval.toLowerCase()}
                    </option>
                  ))}
                </select>
                {fieldErrors.planId && (
                  <p className="text-xs text-destructive" role="alert">
                    {fieldErrors.planId}
                  </p>
                )}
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
                    className={cn("h-9 text-sm", fieldErrorClass(Boolean(fieldErrors.organizationName)))}
                    placeholder="Acme Retail Ltd"
                    value={organizationName}
                    onChange={(e) => {
                      setOrganizationName(e.target.value);
                      clearFieldError("organizationName");
                    }}
                    aria-invalid={Boolean(fieldErrors.organizationName)}
                  />
                  {fieldErrors.organizationName && (
                    <p className="text-xs text-destructive" role="alert">
                      {fieldErrors.organizationName}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ownerName" className="text-xs">
                    Your full name
                  </Label>
                  <Input
                    id="ownerName"
                    className={cn("h-9 text-sm", fieldErrorClass(Boolean(fieldErrors.ownerName)))}
                    placeholder="Jane Doe"
                    value={ownerName}
                    onChange={(e) => {
                      setOwnerName(e.target.value);
                      clearFieldError("ownerName");
                    }}
                    aria-invalid={Boolean(fieldErrors.ownerName)}
                  />
                  {fieldErrors.ownerName && (
                    <p className="text-xs text-destructive" role="alert">
                      {fieldErrors.ownerName}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs">
                    Email
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    className={cn("h-9 text-sm", fieldErrorClass(Boolean(fieldErrors.email)))}
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError("email");
                    }}
                    aria-invalid={Boolean(fieldErrors.email)}
                  />
                  {fieldErrors.email && (
                    <p className="text-xs text-destructive" role="alert">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="password" className="text-xs">
                    Password
                  </Label>
                  <PasswordInput
                    id="password"
                    className={cn("h-9 text-sm", fieldErrorClass(Boolean(fieldErrors.password)))}
                    placeholder="Create a strong password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError("password");
                      clearFieldError("confirmPassword");
                    }}
                    onValidationChange={setPasswordValidation}
                    showPolicy
                    aria-invalid={Boolean(fieldErrors.password)}
                  />
                  {fieldErrors.password && (
                    <p className="text-xs text-destructive" role="alert">
                      {fieldErrors.password}
                    </p>
                  )}
                  <p className="text-[0.65rem] leading-relaxed text-muted-foreground">
                    {getPasswordPolicyText()}
                  </p>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="confirmPassword" className="text-xs">
                    Confirm password
                  </Label>
                  <PasswordInput
                    id="confirmPassword"
                    className={cn(
                      "h-9 text-sm",
                      fieldErrorClass(Boolean(fieldErrors.confirmPassword))
                    )}
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError("confirmPassword");
                    }}
                    aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  />
                  {fieldErrors.confirmPassword && (
                    <p className="text-xs text-destructive" role="alert">
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>
                <div className="space-y-2 sm:col-span-2">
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
                        <Label htmlFor="coupon" className="text-xs">
                          Coupon code
                        </Label>
                        <button
                          type="button"
                          className="text-[0.65rem] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                          onClick={() => {
                            setShowCouponField(false);
                            setCouponCode("");
                            clearFieldError("coupon");
                          }}
                        >
                          Remove
                        </button>
                      </div>
                      <Input
                        id="coupon"
                        className="h-9 text-sm uppercase tracking-wide"
                        placeholder="SAVE20"
                        value={couponCode}
                        aria-invalid={Boolean(fieldErrors.coupon)}
                        onChange={(e) => {
                          setCouponCode(e.target.value.toUpperCase());
                          clearFieldError("coupon");
                        }}
                        onBlur={async () => {
                          if (!couponCode.trim()) {
                            clearFieldError("coupon");
                            return;
                          }
                          const couponMessage = await checkCoupon(couponCode);
                          if (couponMessage) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              coupon: couponMessage,
                            }));
                          }
                        }}
                      />
                      {couponChecking ? (
                        <p className="text-[0.65rem] text-muted-foreground">
                          Checking coupon…
                        </p>
                      ) : fieldErrors.coupon ? (
                        <p className="text-xs text-destructive" role="alert">
                          {fieldErrors.coupon}
                        </p>
                      ) : null}
                    </div>
                  )}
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
                couponChecking ||
                Boolean(fieldErrors.coupon)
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
