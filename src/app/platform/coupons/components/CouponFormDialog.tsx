"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";

export interface CouponRecord {
  id: string;
  code: string;
  description: string | null;
  discountPercent: number | null;
  extraTrialDays: number;
  usedCount: number;
  maxUses: number | null;
  expiresAt: string | null;
  isActive: boolean;
  _count?: { organizations: number };
}

interface CouponFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coupon?: CouponRecord | null;
  onSuccess: () => void;
}

function toDateInput(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function CouponFormDialog({
  open,
  onOpenChange,
  coupon,
  onSuccess,
}: CouponFormDialogProps) {
  const isEdit = Boolean(coupon);
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");
  const [extraTrialDays, setExtraTrialDays] = useState("0");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  useEffect(() => {
    if (!open) return;
    if (coupon) {
      setCode(coupon.code);
      setDescription(coupon.description ?? "");
      setDiscountPercent(
        coupon.discountPercent != null ? String(coupon.discountPercent) : ""
      );
      setExtraTrialDays(String(coupon.extraTrialDays ?? 0));
      setMaxUses(coupon.maxUses != null ? String(coupon.maxUses) : "");
      setExpiresAt(toDateInput(coupon.expiresAt));
    } else {
      setCode("");
      setDescription("");
      setDiscountPercent("");
      setExtraTrialDays("0");
      setMaxUses("");
      setExpiresAt("");
    }
  }, [open, coupon]);

  const save = async () => {
    if (!code.trim()) {
      toast.error("Coupon code is required");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        description: description.trim() || null,
        discountPercent: discountPercent === "" ? null : Number(discountPercent),
        extraTrialDays: Number(extraTrialDays) || 0,
        maxUses: maxUses === "" ? null : Number(maxUses),
        expiresAt: expiresAt ? `${expiresAt}T23:59:59` : null,
      };

      const res = await fetch(
        isEdit ? `/api/platform/coupons/${coupon!.id}` : "/api/platform/coupons",
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        toast.error(
          await readApiError(
            res,
            isEdit ? "Failed to update coupon" : "Failed to create coupon"
          )
        );
        return;
      }

      toast.success(isEdit ? "Coupon updated" : "Coupon created");
      onOpenChange(false);
      onSuccess();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit coupon" : "Create coupon"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update this coupon. Suspended codes cannot be used at registration."
              : "Discount codes and extra trial days for new tenant registrations."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="space-y-2">
            <Label htmlFor="coupon-code">Code</Label>
            <Input
              id="coupon-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SAVE20"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="coupon-description">Description</Label>
            <Input
              id="coupon-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional note"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="coupon-discount">Discount %</Label>
              <Input
                id="coupon-discount"
                type="number"
                min={0}
                max={100}
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="coupon-trial">Extra trial days</Label>
              <Input
                id="coupon-trial"
                type="number"
                min={0}
                value={extraTrialDays}
                onChange={(e) => setExtraTrialDays(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="coupon-max">Max uses</Label>
              <Input
                id="coupon-max"
                type="number"
                min={1}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                placeholder="Unlimited"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="coupon-expires">Expires</Label>
              <Input
                id="coupon-expires"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !code.trim()}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : isEdit ? (
              "Save changes"
            ) : (
              "Create coupon"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
