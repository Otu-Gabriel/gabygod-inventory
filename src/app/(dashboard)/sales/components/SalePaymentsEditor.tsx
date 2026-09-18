"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  SALE_PAYMENT_METHODS,
  createSalePaymentDraft,
  nextUnusedPaymentMethod,
  salePaymentsMatchDue,
  salePaymentsTotal,
  syncSalePaymentAmounts,
  type SalePaymentDraft,
} from "@/lib/sale-payments";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";

interface SalePaymentsEditorProps {
  amountDue: number;
  payments: SalePaymentDraft[];
  onChange: (payments: SalePaymentDraft[]) => void;
  formatCurrency: (value: number) => string;
  disabled?: boolean;
  embedded?: boolean;
}

export function SalePaymentsEditor({
  amountDue,
  payments,
  onChange,
  formatCurrency,
  disabled,
  embedded,
}: SalePaymentsEditorProps) {
  const manualIndexRef = useRef(0);

  useEffect(() => {
    const next = syncSalePaymentAmounts(
      amountDue,
      payments.length ? payments : [createSalePaymentDraft("cash", amountDue)],
      manualIndexRef.current
    );
    const unchanged =
      next.length === payments.length &&
      next.every(
        (payment, index) =>
          payment.method === payments[index]?.method &&
          payment.amount === payments[index]?.amount
      );
    if (!unchanged) onChange(next);
  }, [amountDue]);

  const updatePayments = (
    next: SalePaymentDraft[],
    manualIndex = manualIndexRef.current
  ) => {
    manualIndexRef.current = manualIndex;
    onChange(syncSalePaymentAmounts(amountDue, next, manualIndex));
  };

  const paid = salePaymentsTotal(payments);
  const remaining = Math.max(0, Math.round((amountDue - paid) * 100) / 100);
  const matched = salePaymentsMatchDue(payments, amountDue);

  return (
    <div className={embedded ? "space-y-3" : "space-y-3 rounded-lg border bg-background p-4"}>
      <div className="flex items-start justify-between gap-3">
        <div>
          {embedded ? (
            <p className="text-xs text-muted-foreground">
              Amount due {formatCurrency(amountDue)}. Add another method to split
              the total.
            </p>
          ) : (
            <>
              <Label className="text-sm font-semibold">Payment</Label>
              <p className="text-xs text-muted-foreground">
                Amount due {formatCurrency(amountDue)}. Add another method to split
                the total.
              </p>
            </>
          )}
        </div>
        {payments.length < SALE_PAYMENT_METHODS.length && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() =>
              updatePayments(
                [
                  ...payments,
                  createSalePaymentDraft(
                    nextUnusedPaymentMethod(payments),
                    0
                  ),
                ],
                0
              )
            }
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add method
          </Button>
        )}
      </div>

      <div className="space-y-2">
        {payments.map((payment, index) => {
          const usedElsewhere = new Set(
            payments
              .filter((_, other) => other !== index)
              .map((row) => row.method)
          );
          return (
            <div
              key={payment.key}
              className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] items-end gap-2"
            >
              <div className="space-y-1">
                {index === 0 ? (
                  <Label className="text-xs text-muted-foreground">Method</Label>
                ) : null}
                <Select
                  value={payment.method}
                  disabled={disabled}
                  onValueChange={(method) =>
                    updatePayments(
                      payments.map((row, rowIndex) =>
                        rowIndex === index ? { ...row, method } : row
                      ),
                      manualIndexRef.current
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SALE_PAYMENT_METHODS.filter(
                      (method) =>
                        method.value === payment.method ||
                        !usedElsewhere.has(method.value)
                    ).map((method) => (
                      <SelectItem key={method.value} value={method.value}>
                        {method.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                {index === 0 ? (
                  <Label className="text-xs text-muted-foreground">Amount</Label>
                ) : null}
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={disabled}
                  value={payment.amount === 0 ? "" : payment.amount}
                  placeholder="0"
                  onChange={(event) => {
                    const raw = event.target.value;
                    updatePayments(
                      payments.map((row, rowIndex) =>
                        rowIndex === index
                          ? {
                              ...row,
                              amount: raw === "" ? 0 : parseFloat(raw) || 0,
                            }
                          : row
                      ),
                      index
                    );
                  }}
                />
              </div>
              {payments.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  disabled={disabled}
                  aria-label="Remove payment method"
                  onClick={() =>
                    updatePayments(
                      payments.filter((_, rowIndex) => rowIndex !== index),
                      0
                    )
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              ) : (
                <span className="inline-block w-9" />
              )}
            </div>
          );
        })}
      </div>

      <div
        className={`flex justify-between text-sm ${
          matched ? "text-muted-foreground" : "text-red-600"
        }`}
      >
        <span>
          Paid {formatCurrency(paid)} of {formatCurrency(amountDue)}
        </span>
        <span>
          {matched ? "Balanced" : `Remaining ${formatCurrency(remaining)}`}
        </span>
      </div>
    </div>
  );
}
