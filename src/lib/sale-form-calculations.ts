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
  /** Per-unit discount (list price minus this sale's selling price). */
  discount: number;
  saleUnit: string;
  /** Per-unit price charged on this sale only. Never above catalog (no markup). */
  unitPrice: number;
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

export function getCatalogUnitPrice(
  product: SaleFormProduct,
  saleUnit: string
): number {
  return roundMoney(getProductUnitPrice(product, saleUnit));
}

function clampGivenUnitPrice(catalogUnitPrice: number, givenUnitPrice: number) {
  return roundMoney(
    Math.min(catalogUnitPrice, Math.max(0, givenUnitPrice || 0))
  );
}

export function perUnitDiscountFromPrice(
  catalogUnitPrice: number,
  givenUnitPrice: number
): number {
  const given = clampGivenUnitPrice(catalogUnitPrice, givenUnitPrice);
  return roundMoney(Math.max(0, catalogUnitPrice - given));
}

export function givenUnitPriceFromPerUnitDiscount(
  catalogUnitPrice: number,
  perUnitDiscount: number
): number {
  const discount = roundMoney(
    Math.min(Math.max(0, perUnitDiscount || 0), catalogUnitPrice)
  );
  return roundMoney(catalogUnitPrice - discount);
}

export function lineDiscountAmount(
  perUnitDiscount: number,
  quantity: number
): number {
  return roundMoney((perUnitDiscount || 0) * Math.max(0, quantity || 0));
}

export function applySaleItemPatch(
  product: SaleFormProduct | undefined,
  item: SaleFormItem,
  patch: Partial<SaleFormItem>
): SaleFormItem {
  const next: SaleFormItem = { ...item, ...patch };
  if (!product || !next.productId) {
    return next;
  }

  const catalog = getCatalogUnitPrice(product, next.saleUnit);
  const productPatched = patch.productId !== undefined;
  const saleUnitChanged =
    patch.saleUnit !== undefined && patch.saleUnit !== item.saleUnit;

  if (productPatched || saleUnitChanged) {
    return {
      ...next,
      unitPrice: catalog,
      discount: 0,
    };
  }

  if (patch.unitPrice !== undefined) {
    const unitPrice = clampGivenUnitPrice(catalog, Number(patch.unitPrice) || 0);
    return {
      ...next,
      unitPrice,
      discount: perUnitDiscountFromPrice(catalog, unitPrice),
    };
  }

  if (patch.discount !== undefined) {
    const discount = roundMoney(
      Math.min(Math.max(0, Number(patch.discount) || 0), catalog)
    );
    return {
      ...next,
      discount,
      unitPrice: givenUnitPriceFromPerUnitDiscount(catalog, discount),
    };
  }

  if (patch.quantity !== undefined) {
    const unitPrice = clampGivenUnitPrice(
      catalog,
      Number(next.unitPrice ?? catalog)
    );
    const discount = perUnitDiscountFromPrice(catalog, unitPrice);
    return {
      ...next,
      unitPrice,
      discount,
    };
  }

  return {
    ...next,
    unitPrice: clampGivenUnitPrice(catalog, Number(next.unitPrice ?? catalog)),
    discount: Math.max(0, next.discount || 0),
  };
}

export function resolveSaleLinePricing(
  catalogUnitPrice: number,
  quantity: number,
  unitPrice: number | undefined,
  discount: number | undefined
): { unitPrice: number; discount: number; subtotal: number } {
  const catalog = roundMoney(Math.max(0, catalogUnitPrice));
  const qty = Math.max(0, quantity || 0);
  const given =
    unitPrice != null
      ? clampGivenUnitPrice(catalog, unitPrice)
      : givenUnitPriceFromPerUnitDiscount(catalog, discount || 0);
  const perUnitDiscount = perUnitDiscountFromPrice(catalog, given);
  const lineDiscount = lineDiscountAmount(perUnitDiscount, qty);
  return {
    unitPrice: catalog,
    discount: lineDiscount,
    subtotal: roundMoney(given * qty),
  };
}

export function calculateLineNetSubtotal(
  product: SaleFormProduct,
  item: SaleFormItem
): number {
  return roundMoney(
    calculateLineGrossSubtotal(product, item) -
      lineDiscountAmount(item.discount || 0, item.quantity)
  );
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
    totalDiscount += lineDiscountAmount(item.discount || 0, item.quantity);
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
