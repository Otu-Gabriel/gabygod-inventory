"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrency } from "@/hooks/useCurrency";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { History, Info, ShoppingBag } from "lucide-react";
import { ProductSalesPanel } from "@/components/inventory/ProductSalesPanel";
import { ProductHistoryPanel } from "@/components/history/ProductHistoryPanel";
import { cn } from "@/lib/utils";
import { BranchProductPricingPanel } from "@/components/branch/BranchProductPricingPanel";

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
  consolidatedInventoryView?: boolean;
}

type ProductTab = "details" | "sales" | "history";

export function ProductDetailsModal({
  product,
  open,
  onOpenChange,
  canViewProductCost,
  consolidatedInventoryView = false,
}: ProductDetailsModalProps) {
  const formatCurrency = useCurrency();
  const { data: session } = useSession();
  const [tab, setTab] = useState<ProductTab>("details");

  const canViewSales = hasPermission(
    session?.user?.permissions ?? [],
    Permission.VIEW_SALES
  );
  const canViewHistory = hasPermission(
    session?.user?.permissions ?? [],
    Permission.VIEW_AUDIT_LOGS
  );
  const canEditInventory = hasPermission(
    session?.user?.permissions ?? [],
    Permission.EDIT_INVENTORY
  );

  const availableTabs = useMemo(() => {
    const tabs: Array<{ id: ProductTab; label: string; icon: typeof Info }> = [
      { id: "details", label: "Details", icon: Info },
    ];
    if (canViewSales) {
      tabs.push({ id: "sales", label: "Sales", icon: ShoppingBag });
    }
    if (canViewHistory) {
      tabs.push({ id: "history", label: "History", icon: History });
    }
    return tabs;
  }, [canViewSales, canViewHistory]);

  useEffect(() => {
    if (!open) {
      setTab("details");
      return;
    }
    if (!availableTabs.some((item) => item.id === tab)) {
      setTab("details");
    }
  }, [open, availableTabs, tab]);

  if (!product) return null;

  const lowStock = product.stock <= product.minStock;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[94vh] w-[min(100vw-1rem,56rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
        <DialogHeader className="shrink-0 space-y-1 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
          <DialogTitle className="pr-8 text-base leading-snug sm:text-lg">
            {product.name}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            SKU {product.sku}
            {product.category ? ` · ${product.category}` : ""}
            {product.brand?.name ? ` · ${product.brand.name}` : ""}
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as ProductTab)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 border-b border-border px-3 pt-3 sm:px-6">
            <TabsList
              className={cn(
                "grid h-auto w-full gap-1 bg-muted/70 p-1",
                availableTabs.length === 1 && "grid-cols-1",
                availableTabs.length === 2 && "grid-cols-2",
                availableTabs.length >= 3 && "grid-cols-3"
              )}
            >
              {availableTabs.map((item) => {
                const Icon = item.icon;
                return (
                  <TabsTrigger
                    key={item.id}
                    value={item.id}
                    className="gap-1.5 px-2 py-2 text-[0.7rem] sm:text-sm"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <TabsContent value="details" className="mt-0 space-y-4 focus-visible:ring-0">
              {consolidatedInventoryView ? (
                <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground sm:text-sm">
                  Totals across all branches. Use the navbar branch switcher to
                  edit stock for one location.
                </p>
              ) : null}
              {product.imageUrl && (
                <div className="relative mx-auto h-44 w-full max-w-md overflow-hidden rounded-lg bg-muted sm:h-56">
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

              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <DetailTile label="SKU" value={product.sku} />
                <DetailTile label="Category" value={product.category || "—"} />
                {product.brand && (
                  <DetailTile label="Brand" value={product.brand.name} />
                )}
                <DetailTile
                  label="Price"
                  value={formatCurrency(product.price)}
                />
                {canViewProductCost && product.cost !== null && (
                  <DetailTile
                    label="Cost"
                    value={formatCurrency(product.cost)}
                  />
                )}
                <DetailTile
                  label="Stock"
                  value={`${product.stock} ${product.unit}`}
                />
                <DetailTile
                  label="Min stock"
                  value={`${product.minStock} ${product.unit}`}
                />
                <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                  <p className="text-[0.65rem] font-medium text-muted-foreground sm:text-xs">
                    Status
                  </p>
                  <span
                    className={cn(
                      "mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[0.65rem] font-medium sm:text-xs",
                      lowStock
                        ? "bg-red-500/20 text-red-600"
                        : "bg-green-500/20 text-green-600"
                    )}
                  >
                    {lowStock ? "Low stock" : "In stock"}
                  </span>
                </div>
              </div>

              {canEditInventory && !consolidatedInventoryView ? (
                <BranchProductPricingPanel
                  productId={product.id}
                  catalogPrice={product.price}
                />
              ) : null}

              {Array.isArray(product.variations) &&
                product.variations.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-medium text-muted-foreground sm:text-sm">
                      Variations (per sale unit)
                    </p>
                    <div className="divide-y rounded-lg border border-border">
                      {product.variations.map((v, i) => (
                        <div
                          key={`${v.name}-${i}`}
                          className="flex flex-col gap-1 px-3 py-2.5 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2"
                        >
                          <span className="font-medium">
                            {v.name}{" "}
                            <span className="font-normal text-muted-foreground">
                              ({v.quantityInBaseUnit}{" "}
                              {product.baseUnit || product.unit})
                            </span>
                          </span>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                            <span className="tabular-nums">
                              {formatCurrency(v.price)}
                            </span>
                            {canViewProductCost && (
                              <span className="text-xs text-muted-foreground sm:text-sm">
                                {v.cost != null && v.cost !== undefined
                                  ? `Cost ${formatCurrency(v.cost)}`
                                  : product.cost != null
                                    ? `Fallback ${formatCurrency(product.cost)}`
                                    : "—"}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {product.description && (
                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground sm:text-sm">
                    Description
                  </p>
                  <p className="whitespace-pre-wrap rounded-lg border border-border bg-muted/10 px-3 py-2.5 text-sm leading-relaxed">
                    {product.description}
                  </p>
                </div>
              )}
            </TabsContent>

            {canViewSales && (
              <TabsContent value="sales" className="mt-0 focus-visible:ring-0">
                <ProductSalesPanel
                  productId={product.id}
                  active={open && tab === "sales"}
                />
              </TabsContent>
            )}

            {canViewHistory && (
              <TabsContent value="history" className="mt-0 focus-visible:ring-0">
                <ProductHistoryPanel
                  productId={product.id}
                  active={open && tab === "history"}
                />
              </TabsContent>
            )}
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function DetailTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
      <p className="text-[0.65rem] font-medium text-muted-foreground sm:text-xs">
        {label}
      </p>
      <p className="mt-0.5 break-words text-sm font-semibold sm:text-base">
        {value}
      </p>
    </div>
  );
}
