"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Mail, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function VerifyEmailClient() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";
  const verified = searchParams.get("verified") === "1";
  const registered = searchParams.get("registered") === "1";
  const errorParam = searchParams.get("error");

  const [email, setEmail] = useState(initialEmail);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [resendError, setResendError] = useState("");

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResending(true);
    setResendMessage("");
    setResendError("");

    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResendError(data.error || "Failed to resend verification email");
        return;
      }
      setResendMessage(
        data.message ||
          "If an unverified account exists, a new link has been sent."
      );
    } catch {
      setResendError("Failed to resend verification email");
    } finally {
      setResending(false);
    }
  };

  const errorMessage =
    errorParam === "missing_token"
      ? "The verification link is invalid."
      : errorParam
        ? decodeURIComponent(errorParam)
        : null;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/[0.12] via-background to-cyan-500/[0.12]"
        aria-hidden
      />

      <Card className="relative z-10 w-full max-w-md border-border/60 bg-card/90 shadow-xl backdrop-blur-md">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            {verified ? (
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            ) : errorMessage ? (
              <AlertCircle className="h-6 w-6 text-destructive" />
            ) : (
              <Mail className="h-6 w-6 text-primary" />
            )}
          </div>
          <CardTitle className="text-base sm:text-lg">
            {verified
              ? "Email verified"
              : errorMessage
                ? "Verification failed"
                : "Verify your email"}
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            {verified
              ? "Your email is confirmed. You can now sign in to your account."
              : errorMessage
                ? errorMessage
                : registered
                  ? "We sent a verification link to your inbox. Open it to finish onboarding before signing in."
                  : "Check your inbox for the verification link, or resend it below."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {verified ? (
            <Link href="/login">
              <Button className="w-full">Go to sign in</Button>
            </Link>
          ) : (
            <>
              <form onSubmit={handleResend} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="verify-email" className="text-xs">
                    Email address
                  </Label>
                  <Input
                    id="verify-email"
                    type="email"
                    className="h-9 text-sm"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full"
                  disabled={resending || !email}
                >
                  {resending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Sending…
                    </>
                  ) : (
                    "Resend verification email"
                  )}
                </Button>
              </form>

              {resendMessage && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  {resendMessage}
                </p>
              )}
              {resendError && (
                <p className="text-xs text-destructive">{resendError}</p>
              )}

              <p className="text-center text-xs text-muted-foreground">
                Already verified?{" "}
                <Link href="/login" className="text-primary underline">
                  Sign in
                </Link>
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
