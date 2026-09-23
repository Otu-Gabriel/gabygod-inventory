"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function RegisterCompleteClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const reference = searchParams.get("reference");
  const token = searchParams.get("token");
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!reference || !token) {
      setStatus("error");
      setMessage("Missing payment verification details");
      return;
    }

    fetch("/api/billing/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference, token }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setStatus("success");
          setMessage(
            "Payment confirmed. An email has been sent to verify your account, then sign in."
          );
        } else {
          setStatus("error");
          setMessage(data.error || "Payment verification failed");
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Verification failed");
      });
  }, [reference, token]);

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            {status === "loading" && "Verifying payment..."}
            {status === "success" && "Registration complete"}
            {status === "error" && "Payment issue"}
          </CardTitle>
          <CardDescription>{message}</CardDescription>
        </CardHeader>
        <CardContent>
          {status !== "loading" && (
            <Button
              className="w-full"
              onClick={() => router.push("/verify-email")}
            >
              Resend verification email
            </Button>
          )}
          {status === "success" && (
            <Button
              variant="outline"
              className="mt-2 w-full"
              onClick={() => router.push("/login")}
            >
              Go to login
            </Button>
          )}
          {status === "error" && (
            <Link
              href="/register"
              className="mt-2 block text-center text-sm text-primary underline"
            >
              Try again
            </Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
