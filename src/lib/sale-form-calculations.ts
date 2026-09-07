import {
  getProductVariations,
  getProductUnitPrice,
  getBaseQuantity,
  type ProductLike,
} from "@/lib/product-variations";
import {
  computeInstallmentPricing,
  type InstallmentPricingAdjustmentType,
} from "@/lib/installment-pricing";
import { buildInstallmentPaymentSchedule } from "@/lib/installment-plan-schedule";
import { roundMoney } from "@/lib/utils";

export type SaleFormItem = {
  productId: string;
  quantity: number;
  discount: number;
  saleUnit: string;
};

export type SaleFormProduct = ProductLike & {
  id: string;
  name: string;
  stock: number;
  unit?: string;
  sku?: string;
  category?: string;
};

export { getProductVariations, getProductUnitPrice };

export function formatProductStockDisplay(product: SaleFormProduct): string {
  return `${product.stock} ${product.baseUnit || product.unit || "items"}`;
}

export function getItemBaseQuantity(
  product: SaleFormProduct,
  item: Pick<SaleFormItem, "quantity" | "saleUnit">
): number {
  return getBaseQuantity(product, item.quantity, item.saleUnit);
}

export function calculateLineGrossSubtotal(
  product: SaleFormProduct,
  item: Pick<SaleFormItem, "quantity" | "saleUnit">
): number {
  return getProductUnitPrice(product, item.saleUnit) * item.quantity;
}

export function calculateLineNetSubtotal(
  product: SaleFormProduct,
  item: SaleFormItem
): number {
  return calculateLineGrossSubtotal(product, item) - (item.discount || 0);
}

export function calculateSaleCatalogTotals(
  items: SaleFormItem[],
  products: SaleFormProduct[]
): { subtotal: number; totalDiscount: number; total: number } {
  let subtotal = 0;
  let totalDiscount = 0;

  for (const item of items) {
    if (!item.productId) continue;
    const product = products.find((p) => p.id === item.productId);
    if (!product) continue;

    subtotal += calculateLineGrossSubtotal(product, item);
    totalDiscount += item.discount || 0;
  }

  return {
    subtotal,
    totalDiscount,
    total: subtotal - totalDiscount,
  };
}

export function previewInstallmentPricing(
  catalogTotal: number,
  isInstallment: boolean,
  pricingAdjustment: InstallmentPricingAdjustmentType,
  adjustmentValue: number
) {
  return computeInstallmentPricing(
    catalogTotal,
    isInstallment ? pricingAdjustment : "NONE",
    isInstallment ? adjustmentValue : 0
  );
}

export function previewInstallmentSchedule(input: {
  finalTotal: number;
  downPayment: number;
  numberOfInstallments: number;
  frequency: string;
  startDate: string | Date;
}) {
  const remainingAmount = roundMoney(
    Math.max(0, input.finalTotal - input.downPayment)
  );
  if (input.numberOfInstallments <= 0 || remainingAmount <= 0) {
    return [];
  }

  const start =
    input.startDate instanceof Date
      ? input.startDate
      : new Date(input.startDate);

  return buildInstallmentPaymentSchedule({
    remainingAmount,
    numberOfInstallments: input.numberOfInstallments,
    frequency: input.frequency,
    startDate: start,
  });
}

export function previewAverageInstallmentAmount(
  finalTotal: number,
  downPayment: number,
  numberOfInstallments: number
): number {
  if (numberOfInstallments <= 0) return 0;
  return roundMoney(
    Math.max(0, finalTotal - downPayment) / numberOfInstallments
  );
}
