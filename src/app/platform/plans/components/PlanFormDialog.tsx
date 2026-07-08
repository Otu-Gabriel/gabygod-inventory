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
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PLATFORM_CURRENCIES, getCurrencyMeta } from "@/lib/platform-currency";

export interface PlanRecord {
  id: string;
  name: string;
  description: string | null;
  amount: number;
  currency: string;
  interval: string;
  isDefault: boolean;
  isActive: boolean;
  maxUsers: number | null;
  maxProducts: number | null;
  maxEmployees: number | null;
  allowExports: boolean;
  allowReports: boolean;
  allowInstallments: boolean;
  allowAuditLogs: boolean;
  _count?: { organizations: number };
}

interface PlanFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan?: PlanRecord | null;
  defaultCurrency: string;
  makeDefault?: boolean;
  onSuccess: () => void;
}

export function PlanFormDialog({
  open,
  onOpenChange,
  plan,
  defaultCurrency,
  makeDefault = false,
  onSuccess,
}: PlanFormDialogProps) {
  const isEdit = Boolean(plan);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [interval, setInterval] = useState("MONTHLY");
  const [isDefault, setIsDefault] = useState(false);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (open) {
      if (plan) {
        setName(plan.name);
        setDescription(plan.description ?? "");
        setAmount(String(plan.amount / 100));
        setCurrency(plan.currency);
        setInterval(plan.interval);
        setIsDefault(plan.isDefault);
        setIsActive(plan.isActive);
      } else {
        setName("");
        setDescription("");
        setAmount("");
        setCurrency(defaultCurrency);
        setInterval("MONTHLY");
        setIsDefault(makeDefault);
        setIsActive(true);
      }
    }
  }, [open, plan, makeDefault, defaultCurrency]);

  const currencyMeta = getCurrencyMeta(currency);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        description: description || null,
        amount: Math.round(parseFloat(amount) * 100),
        currency,
        interval,
        isDefault,
        isActive,
      };

      const res = await fetch(
        isEdit ? `/api/platform/plans/${plan!.id}` : "/api/platform/plans",
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            isDefault: isEdit ? isDefault : isDefault || makeDefault,
          }),
        }
      );

      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Failed to save plan");
        return;
      }

      onSuccess();
      onOpenChange(false);
    } catch {
      toast.error("Failed to save plan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit plan" : "Create plan"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update plan details. Price changes apply to new subscriptions."
              : `New plan will use ${currencyMeta.label}.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="plan-name">Name</Label>
            <Input
              id="plan-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-description">Description (optional)</Label>
            <Input
              id="plan-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-currency">Currency</Label>
            <select
              id="plan-currency"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {PLATFORM_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-amount">Amount ({currency})</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                {currencyMeta.symbol}
              </span>
              <Input
                id="plan-amount"
                type="number"
                min="0"
                step="0.01"
                className="pl-7"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-interval">Billing interval</Label>
            <select
              id="plan-interval"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={interval}
              onChange={(e) => setInterval(e.target.value)}
            >
              <option value="MONTHLY">Monthly</option>
              <option value="YEARLY">Yearly</option>
            </select>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="plan-default"
                checked={isDefault}
                onCheckedChange={(v) => setIsDefault(Boolean(v))}
              />
              <Label htmlFor="plan-default">Default plan for new sign-ups</Label>
            </div>
            {isEdit && (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="plan-active"
                  checked={isActive}
                  onCheckedChange={(v) => setIsActive(Boolean(v))}
                />
                <Label htmlFor="plan-active">Active (visible for subscription)</Label>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !name || !amount}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : isEdit ? (
                "Save changes"
              ) : (
                "Create plan"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
