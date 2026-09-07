"use client";

import { Loader2, Mail, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PendingEmailChangeBannerProps {
  pendingEmail: string;
  onCancel: () => void;
  onResend: () => void;
  cancelling?: boolean;
  resending?: boolean;
}

export function PendingEmailChangeBanner({
  pendingEmail,
  onCancel,
  onResend,
  cancelling = false,
  resending = false,
}: PendingEmailChangeBannerProps) {
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
      <div className="flex items-start gap-2">
        <Mail className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="font-medium text-foreground">Email change pending</p>
            <p className="mt-1 text-muted-foreground">
              We sent a confirmation link to{" "}
              <span className="font-medium text-foreground">{pendingEmail}</span>
              . Your current email stays active until you confirm.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResend}
              disabled={resending || cancelling}
            >
              {resending ? (
                <>
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  Sending…
                </>
              ) : (
                "Resend confirmation"
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCancel}
              disabled={resending || cancelling}
            >
              {cancelling ? (
                <>
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  Cancelling…
                </>
              ) : (
                <>
                  <X className="mr-1.5 h-3.5 w-3.5" />
                  Cancel request
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
