"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useCurrency } from "@/hooks/useCurrency";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { History } from "lucide-react";
import { ProductHistoryModal } from "@/components/history/ProductHistoryModal";

export interface ProductDetailsProduct {
  id: string;
  name: string;
  description: string | null;
  sku: string;
  category: string;
  price: number;
  cost: number | null;
  baseUnit?: string;
  variations?: Array<{
    name: string;
    quantityInBaseUnit: number;
    price: number;
    cost?: number | null;
  }>;
  stock: number;
  minStock: number;
  unit: string;
  imageUrl: string | null;
  brand: {
    id: string;
    name: string;
  } | null;
}

interface ProductDetailsModalProps {
  product: ProductDetailsProduct | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canViewProductCost: boolean;
}

export function ProductDetailsModal({
  product,
  open,
  onOpenChange,
  canViewProductCost,
}: ProductDetailsModalProps) {
  const formatCurrency = useCurrency();
  const { data: session } = useSession();
  const [historyOpen, setHistoryOpen] = useState(false);

  const canViewHistory = hasPermission(
    session?.user?.permissions ?? [],
    Permission.VIEW_AUDIT_LOGS
  );

  if (!product) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <DialogTitle className="pr-8">{product.name}</DialogTitle>
                <DialogDescription>Product details</DialogDescription>
              </div>
              {canViewHistory && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 gap-2"
                  onClick={() => setHistoryOpen(true)}
                >
                  <History className="h-4 w-4" />
                  Product history
                </Button>
              )}
            </div>
          </DialogHeader>
          <div className="space-y-4">
            {product.imageUrl && (
              <div className="relative h-64 w-full overflow-hidden rounded-lg bg-muted">
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm font-medium text-muted-foreground">SKU</p>
                <p className="text-base font-semibold">{product.sku}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Category
                </p>
                <p className="text-base font-semibold">{product.category}</p>
              </div>
              {product.brand && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Brand
                  </p>
                  <p className="text-base font-semibold">{product.brand.name}</p>
                </div>
              )}
              <div>
                <p className="text-sm font-medium text-muted-foreground">Price</p>
                <p className="text-base font-semibold">
                  {formatCurrency(product.price)}
                </p>
              </div>
              {canViewProductCost && product.cost !== null && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Cost
                  </p>
                  <p className="text-base font-semibold">
                    {formatCurrency(product.cost)}
                  </p>
                </div>
              )}
              <div>
                <p className="text-sm font-medium text-muted-foreground">Stock</p>
                <p className="text-base font-semibold">
                  {product.stock} {product.unit}
                </p>
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Min Stock
                </p>
                <p className="text-base font-semibold">
                  {product.minStock} {product.unit}
                </p>
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Status
                </p>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                    product.stock <= product.minStock
                      ? "bg-red-500/20 text-red-500"
                      : "bg-green-500/20 text-green-500"
                  }`}
                >
                  {product.stock <= product.minStock ? "Low Stock" : "In Stock"}
                </span>
              </div>
            </div>

            {Array.isArray(product.variations) && product.variations.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-muted-foreground">
                  Variations (per sale unit)
                </p>
                <div className="divide-y rounded-md border">
                  {product.variations.map((v, i) => (
                    <div
                      key={`${v.name}-${i}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <span className="font-medium">
                        {v.name}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({v.quantityInBaseUnit}{" "}
                          {product.baseUnit || product.unit})
                        </span>
                      </span>
                      <span>{formatCurrency(v.price)}</span>
                      {canViewProductCost && (
                        <span className="text-muted-foreground">
                          {v.cost != null && v.cost !== undefined
                            ? `Cost ${formatCurrency(v.cost)}`
                            : product.cost != null
                              ? `Fallback ${formatCurrency(product.cost)}`
                              : "—"}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {product.description && (
              <div>
                <p className="mb-2 text-sm font-medium text-muted-foreground">
                  Description
                </p>
                <p className="whitespace-pre-wrap text-base">
                  {product.description}
                </p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {canViewHistory && (
        <ProductHistoryModal
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          productId={product.id}
          productName={product.name}
        />
      )}
    </>
  );
}
