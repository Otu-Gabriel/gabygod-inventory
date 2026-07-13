"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getPasswordPolicyText,
  validatePassword,
  type PasswordValidationResult,
} from "@/lib/password-policy";

export function ResetPasswordClient() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [checkingToken, setCheckingToken] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordValidation, setPasswordValidation] =
    useState<PasswordValidationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setCheckingToken(false);
      setTokenError("Invalid reset link");
      return;
    }

    fetch(`/api/auth/reset-password?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.valid) {
          setTokenError(data.error || "Invalid or expired reset link");
          setTokenValid(false);
          return;
        }
        setTokenValid(true);
      })
      .catch(() => {
        setTokenError("Failed to validate reset link");
      })
      .finally(() => {
        setCheckingToken(false);
      });
  }, [token]);

  const passwordReady =
    password.length > 0 &&
    confirmPassword.length > 0 &&
    password === confirmPassword &&
    (passwordValidation?.isValid ?? false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    const validation = validatePassword(password);
    if (!validation.isValid) {
      setPasswordValidation(validation);
      setError(validation.errors.join(". "));
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        const message =
          Array.isArray(data.details) && data.details.length > 0
            ? data.details.join(". ")
            : data.error || "Failed to reset password";
        setError(message);
        return;
      }

      setSuccess(true);
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/[0.12] via-background to-cyan-500/[0.12]"
        aria-hidden
      />

      <Card className="relative z-10 w-full max-w-md border-border/60 bg-card/90 shadow-xl backdrop-blur-md">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            {success ? (
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            ) : tokenError ? (
              <AlertCircle className="h-6 w-6 text-destructive" />
            ) : (
              <KeyRound className="h-6 w-6 text-primary" />
            )}
          </div>
          <CardTitle className="text-base sm:text-lg">
            {success
              ? "Password updated"
              : tokenError
                ? "Reset link invalid"
                : "Choose a new password"}
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            {success
              ? "Your password has been reset. You can now sign in with your new password."
              : tokenError
                ? tokenError
                : "Enter a strong password for your account."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {checkingToken ? (
            <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Validating reset link…
            </div>
          ) : success ? (
            <Link href="/login?reset=1">
              <Button className="w-full">Go to sign in</Button>
            </Link>
          ) : tokenValid ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs">
                  New password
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

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword" className="text-xs">
                  Confirm new password
                </Label>
                <PasswordInput
                  id="confirmPassword"
                  className="h-9 text-sm"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                {confirmPassword.length > 0 && password !== confirmPassword && (
                  <p className="text-xs text-destructive">
                    Passwords do not match
                  </p>
                )}
              </div>

              {error && <p className="text-xs text-destructive">{error}</p>}

              <Button
                type="submit"
                className="w-full"
                disabled={loading || !passwordReady}
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Updating…
                  </>
                ) : (
                  "Reset password"
                )}
              </Button>
            </form>
          ) : (
            <>
              <Link href="/forgot-password">
                <Button className="w-full">Request a new reset link</Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" className="w-full">
                  Back to sign in
                </Button>
              </Link>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
