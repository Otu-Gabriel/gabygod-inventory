"use client";

import { useEffect, useState } from "react";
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
import { numericInputValue, parseIntInput, roundMoney } from "@/lib/utils";
import {
  calculateLineNetSubtotal,
  formatProductStockDisplay,
  getCatalogUnitPrice,
  getItemBaseQuantity,
  getProductVariations,
  type SaleFormItem,
  type SaleFormProduct,
} from "@/lib/sale-form-calculations";
import { PackagePlus } from "lucide-react";

interface SaleItemPriceRowProps {
  item: SaleFormItem;
  product?: SaleFormProduct;
  formatCurrency: (value: number) => string;
  canRemove?: boolean;
  canRestock?: boolean;
  onChange: (patch: Partial<SaleFormItem>) => void;
  onRemove?: () => void;
  onRestock?: () => void;
}

export function SaleItemPriceRow({
  item,
  product,
  formatCurrency,
  canRemove,
  canRestock,
  onChange,
  onRemove,
  onRestock,
}: SaleItemPriceRowProps) {
  const catalogUnitPrice = product
    ? getCatalogUnitPrice(product, item.saleUnit)
    : 0;
  const requestedBaseQty = product ? getItemBaseQuantity(product, item) : 0;
  const insufficientStock =
    Boolean(product) && requestedBaseQty > (product?.stock ?? 0);
  const outOfStock = Boolean(product) && (product?.stock ?? 0) <= 0;
  const showRestock = Boolean(canRestock && product && (outOfStock || insufficientStock));
  const lineNet = product ? calculateLineNetSubtotal(product, item) : 0;
  const lineAdjustment = roundMoney(
    (catalogUnitPrice - (item.unitPrice || 0)) * Math.max(0, item.quantity || 0)
  );
  const totalLineDiscount = Math.max(0, lineAdjustment);
  const totalLineMarkup = Math.max(0, -lineAdjustment);
  const [priceDraft, setPriceDraft] = useState<string | null>(null);
  const [discountDraft, setDiscountDraft] = useState<string | null>(null);

  useEffect(() => {
    setPriceDraft(null);
    setDiscountDraft(null);
  }, [item.productId, item.saleUnit]);

  const commitPrice = (raw: string) => {
    if (raw.trim() === "" || raw === "." || raw === "-" || raw.endsWith(".")) {
      return;
    }
    const parsed = parseFloat(raw);
    if (Number.isNaN(parsed)) return;
    onChange({ unitPrice: parsed });
  };

  const commitDiscount = (raw: string) => {
    if (raw.trim() === "" || raw === "." || raw.endsWith(".")) {
      return;
    }
    const parsed = parseFloat(raw);
    if (Number.isNaN(parsed)) return;
    onChange({ discount: parsed });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
          {product && getProductVariations(product).length > 0 ? (
            <div className="space-y-2">
              <Label>Sell As</Label>
              <Select
                value={item.saleUnit}
                onValueChange={(value) => onChange({ saleUnit: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {getProductVariations(product).map((variation) => (
                    <SelectItem key={variation.name} value={variation.name}>
                      {variation.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Sell As</Label>
              <Input value={item.saleUnit || "item"} disabled className="bg-muted" />
            </div>
          )}
          <div className="space-y-2">
            <Label>Quantity</Label>
            <Input
              type="number"
              min="1"
              value={numericInputValue(item.quantity)}
              onChange={(e) =>
                onChange({ quantity: parseIntInput(e.target.value, 0) })
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Price</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              disabled={!product}
              value={
                !product
                  ? ""
                  : priceDraft !== null
                    ? priceDraft
                    : item.unitPrice === 0
                      ? ""
                      : item.unitPrice
              }
              placeholder={product ? String(catalogUnitPrice) : "0"}
              onChange={(e) => {
                const raw = e.target.value;
                setPriceDraft(raw);
                commitPrice(raw);
              }}
              onBlur={() => {
                if (priceDraft === null) return;
                if (priceDraft.trim() === "") {
                  onChange({ unitPrice: catalogUnitPrice });
                } else {
                  commitPrice(priceDraft);
                }
                setPriceDraft(null);
              }}
            />
          </div>
          <div className="space-y-2">
            <Label>Discount</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              disabled={!product}
              value={
                discountDraft !== null
                  ? discountDraft
                  : item.discount === 0
                    ? ""
                    : item.discount
              }
              placeholder="0"
              onChange={(e) => {
                const raw = e.target.value;
                setDiscountDraft(raw);
                commitDiscount(raw);
              }}
              onBlur={() => {
                if (discountDraft === null) return;
                if (discountDraft.trim() === "") {
                  onChange({ discount: 0 });
                } else {
                  commitDiscount(discountDraft);
                }
                setDiscountDraft(null);
              }}
            />
          </div>
        </div>
        {canRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onRemove}
            className="shrink-0"
            aria-label="Remove item"
          >
            ×
          </Button>
        )}
      </div>

      {product && (
        <div className="rounded-md border bg-background/80 px-3 py-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-muted-foreground">Subtotal</span>
            <span className="text-sm font-semibold tabular-nums">
              {formatCurrency(lineNet)}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatCurrency(item.unitPrice)} × {item.quantity}
            {totalLineDiscount > 0 ? (
              <span className="text-red-600">
                {" "}
                − {formatCurrency(totalLineDiscount)} discount
              </span>
            ) : totalLineMarkup > 0 ? (
              <span className="text-green-600">
                {" "}
                + {formatCurrency(totalLineMarkup)} markup
              </span>
            ) : null}
          </p>
        </div>
      )}

      {outOfStock && (
        <div className="flex flex-col gap-2 rounded-md bg-red-50 p-2 text-sm text-red-600 dark:bg-red-950/40 sm:flex-row sm:items-center sm:justify-between">
          <span>Out of stock. Restock this item before completing the sale.</span>
          {showRestock && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0 border-red-200 bg-background"
              onClick={onRestock}
            >
              <PackagePlus className="mr-1.5 h-4 w-4" />
              Restock
            </Button>
          )}
        </div>
      )}
      {insufficientStock && !outOfStock && (
        <div className="flex flex-col gap-2 rounded-md bg-red-50 p-2 text-sm text-red-600 dark:bg-red-950/40 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Insufficient stock. Available: {formatProductStockDisplay(product!)} ·
            Requested: {requestedBaseQty} item(s).
          </span>
          {showRestock && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0 border-red-200 bg-background"
              onClick={onRestock}
            >
              <PackagePlus className="mr-1.5 h-4 w-4" />
              Restock
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
