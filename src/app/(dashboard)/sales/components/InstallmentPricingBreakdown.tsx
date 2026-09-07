"use client";

import { useCurrency } from "@/hooks/useCurrency";
import { describeInstallmentPricingAdjustment } from "@/lib/installment-pricing";
import type { InstallmentPricingAdjustment } from "@prisma/client";

interface InstallmentPlanPricing {
  catalogTotal: number;
  pricingAdjustment: InstallmentPricingAdjustment;
  adjustmentValue: number | null;
  adjustmentAmount: number;
  totalAmount: number;
}

interface InstallmentPricingBreakdownProps {
  plan: InstallmentPlanPricing;
  itemsSubtotal?: number;
}

export function InstallmentPricingBreakdown({
  plan,
  itemsSubtotal,
}: InstallmentPricingBreakdownProps) {
  const formatCurrency = useCurrency();
  const catalogTotal =
    plan.catalogTotal > 0 ? plan.catalogTotal : (itemsSubtotal ?? plan.totalAmount);
  const showAdjustment =
    plan.pricingAdjustment !== "NONE" || plan.adjustmentAmount !== 0;

  if (!showAdjustment && catalogTotal === plan.totalAmount) {
    return null;
  }

  return (
    <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
      <div className="font-medium">Installment pricing</div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Catalog total</span>
        <span>{formatCurrency(catalogTotal)}</span>
      </div>
      {showAdjustment && (
        <>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Rule</span>
            <span className="text-right">
              {describeInstallmentPricingAdjustment(
                plan.pricingAdjustment,
                plan.adjustmentValue,
                plan.adjustmentAmount,
                formatCurrency
              )}
            </span>
          </div>
          {plan.adjustmentAmount !== 0 && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {plan.adjustmentAmount > 0 ? "Markup" : "Discount"}
              </span>
              <span
                className={
                  plan.adjustmentAmount > 0 ? "text-orange-600" : "text-green-600"
                }
              >
                {plan.adjustmentAmount > 0 ? "+" : "-"}
                {formatCurrency(Math.abs(plan.adjustmentAmount))}
              </span>
            </div>
          )}
        </>
      )}
      <div className="flex justify-between border-t pt-1 font-medium">
        <span>Final sale total</span>
        <span>{formatCurrency(plan.totalAmount)}</span>
      </div>
    </div>
  );
}
