import { roundMoney } from "@/lib/utils";

export function formatSaleUnitLabel(saleUnit?: string | null): string {
  const unit = (saleUnit || "item").trim() || "item";
  return `${unit}(s)`;
}

export function saleLineReceiptAmounts(
  item: {
    quantity: number;
    price: number;
    discount: number;
    subtotal: number;
  },
  options: {
    showDiscount: boolean;
    saleTotal: number;
    itemsSubtotal: number;
  }
): { unitPrice: number; discount: number; subtotal: number } {
  if (options.showDiscount) {
    return {
      unitPrice: item.price,
      discount: item.discount || 0,
      subtotal: item.subtotal,
    };
  }

  const catalogShare = item.subtotal;
  const allocated =
    options.itemsSubtotal > 0
      ? (catalogShare * options.saleTotal) / options.itemsSubtotal
      : catalogShare;
  const qty = Math.max(0, item.quantity || 0);
  return {
    unitPrice: qty > 0 ? roundMoney(allocated / qty) : roundMoney(allocated),
    discount: 0,
    subtotal: roundMoney(allocated),
  };
}
