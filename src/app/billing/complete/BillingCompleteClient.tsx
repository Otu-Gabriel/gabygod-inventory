"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDefaultTenantRoute } from "@/lib/tenant-navigation";

export function BillingCompleteClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data: session, update } = useSession();
  const reference = searchParams.get("reference");
  const token = searchParams.get("token");
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");

  useEffect(() => {
    if (!reference) {
      setStatus("error");
      return;
    }

    fetch("/api/billing/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reference,
        ...(token ? { token } : {}),
      }),
    })
      .then((r) => r.json())
      .then(async (data) => {
        if (data.success) {
          setStatus("success");
          const updated = await update();
          const permissions =
            updated?.user?.permissions ?? session?.user?.permissions;
          setTimeout(
            () => router.push(getDefaultTenantRoute(permissions)),
            2000
          );
        } else {
          setStatus("error");
        }
      })
      .catch(() => setStatus("error"));
  }, [reference, token, router, update]);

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
            {status === "success" && "Your subscription has been updated. Redirecting to your workspace..."}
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
