import { InstallmentPricingAdjustment } from "@prisma/client";
import { roundMoney } from "@/lib/utils";

export type InstallmentPricingAdjustmentType = InstallmentPricingAdjustment;

export interface InstallmentPricingResult {
  catalogTotal: number;
  pricingAdjustment: InstallmentPricingAdjustmentType;
  adjustmentValue: number | null;
  adjustmentAmount: number;
  finalTotal: number;
}

export function computeInstallmentPricing(
  catalogTotal: number,
  pricingAdjustment: InstallmentPricingAdjustmentType = "NONE",
  adjustmentValue = 0
): InstallmentPricingResult {
  const catalog = roundMoney(Math.max(0, catalogTotal));
  let adjustmentAmount = 0;
  let finalTotal = catalog;
  let storedValue: number | null = null;

  switch (pricingAdjustment) {
    case "MARKUP_PERCENT": {
      const pct = Math.max(0, adjustmentValue);
      storedValue = pct;
      adjustmentAmount = roundMoney(catalog * (pct / 100));
      finalTotal = roundMoney(catalog + adjustmentAmount);
      break;
    }
    case "MARKUP_FIXED": {
      const fixed = Math.max(0, adjustmentValue);
      storedValue = fixed;
      adjustmentAmount = roundMoney(fixed);
      finalTotal = roundMoney(catalog + adjustmentAmount);
      break;
    }
    case "DISCOUNT_PERCENT": {
      const pct = Math.min(100, Math.max(0, adjustmentValue));
      storedValue = pct;
      adjustmentAmount = -roundMoney(catalog * (pct / 100));
      finalTotal = roundMoney(Math.max(0, catalog + adjustmentAmount));
      break;
    }
    case "DISCOUNT_FIXED": {
      const fixed = Math.min(catalog, Math.max(0, adjustmentValue));
      storedValue = fixed;
      adjustmentAmount = -roundMoney(fixed);
      finalTotal = roundMoney(Math.max(0, catalog + adjustmentAmount));
      break;
    }
    case "CUSTOM": {
      const custom = roundMoney(Math.max(0, adjustmentValue));
      storedValue = custom;
      finalTotal = custom;
      adjustmentAmount = roundMoney(finalTotal - catalog);
      break;
    }
    case "NONE":
    default:
      adjustmentAmount = 0;
      finalTotal = catalog;
      storedValue = null;
      break;
  }

  return {
    catalogTotal: catalog,
    pricingAdjustment,
    adjustmentValue: storedValue,
    adjustmentAmount,
    finalTotal,
  };
}

export function parseInstallmentPricingAdjustment(
  value: unknown
): InstallmentPricingAdjustmentType {
  const allowed: InstallmentPricingAdjustmentType[] = [
    "NONE",
    "MARKUP_PERCENT",
    "MARKUP_FIXED",
    "DISCOUNT_PERCENT",
    "DISCOUNT_FIXED",
    "CUSTOM",
  ];
  if (
    typeof value === "string" &&
    allowed.includes(value as InstallmentPricingAdjustmentType)
  ) {
    return value as InstallmentPricingAdjustmentType;
  }
  return "NONE";
}

export function describeInstallmentPricingAdjustment(
  pricingAdjustment: InstallmentPricingAdjustmentType,
  adjustmentValue: number | null,
  adjustmentAmount: number,
  formatCurrency: (amount: number) => string
): string {
  switch (pricingAdjustment) {
    case "MARKUP_PERCENT":
      return `${adjustmentValue ?? 0}% markup (${formatCurrency(adjustmentAmount)})`;
    case "MARKUP_FIXED":
      return `Fixed markup ${formatCurrency(adjustmentAmount)}`;
    case "DISCOUNT_PERCENT":
      return `${adjustmentValue ?? 0}% discount (${formatCurrency(Math.abs(adjustmentAmount))})`;
    case "DISCOUNT_FIXED":
      return `Fixed discount ${formatCurrency(Math.abs(adjustmentAmount))}`;
    case "CUSTOM":
      return `Custom total ${formatCurrency(adjustmentValue ?? 0)}`;
    case "NONE":
    default:
      return "Same as catalog";
  }
}

export const INSTALLMENT_PRICING_OPTIONS: Array<{
  value: InstallmentPricingAdjustmentType;
  label: string;
}> = [
  { value: "NONE", label: "Maintain product price" },
  { value: "MARKUP_PERCENT", label: "Add increment in (%)" },
  { value: "MARKUP_FIXED", label: "Add increment in (amount)" },
  { value: "DISCOUNT_PERCENT", label: "Apply discount in (%)" },
  { value: "DISCOUNT_FIXED", label: "Apply discount (amount)" },
  { value: "CUSTOM", label: "Custom total" },
];
