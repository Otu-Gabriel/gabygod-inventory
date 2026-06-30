import { Suspense } from "react";
import { RegisterCompleteClient } from "./RegisterCompleteClient";

export default function RegisterCompletePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          Verifying payment...
        </div>
      }
    >
      <RegisterCompleteClient />
    </Suspense>
  );
}
