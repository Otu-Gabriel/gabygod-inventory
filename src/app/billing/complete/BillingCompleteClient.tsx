"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function BillingCompleteClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { update } = useSession();
  const reference = searchParams.get("reference");
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");

  useEffect(() => {
    if (!reference) {
      setStatus("error");
      return;
    }
    fetch(`/api/billing/verify?reference=${encodeURIComponent(reference)}`)
      .then((r) => r.json())
      .then(async (data) => {
        if (data.success) {
          setStatus("success");
          await update();
          setTimeout(() => router.push("/"), 2000);
        } else {
          setStatus("error");
        }
      })
      .catch(() => setStatus("error"));
  }, [reference, router, update]);

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            {status === "loading" && "Processing payment..."}
            {status === "success" && "Payment successful"}
            {status === "error" && "Payment failed"}
          </CardTitle>
          <CardDescription>
            {status === "success" && "Your subscription has been updated. Redirecting to dashboard..."}
            {status === "error" && "Please try again from the billing page."}
          </CardDescription>
        </CardHeader>
        {status === "error" && (
          <CardContent>
            <Button className="w-full" onClick={() => router.push("/billing")}>
              Back to billing
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
