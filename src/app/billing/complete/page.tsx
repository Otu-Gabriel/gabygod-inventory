import { Suspense } from "react";
import { BillingCompleteClient } from "./BillingCompleteClient";

export default function BillingCompletePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          Processing payment...
        </div>
      }
    >
      <BillingCompleteClient />
    </Suspense>
  );
}
