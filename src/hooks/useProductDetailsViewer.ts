"use client";

import { useCallback, useState } from "react";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { toast } from "sonner";
import type { ProductDetailsProduct } from "@/components/inventory/ProductDetailsModal";

export function useProductDetailsViewer() {
  const { data: session } = useSession();
  const [product, setProduct] = useState<ProductDetailsProduct | null>(null);
  const [open, setOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const canViewInventory = hasPermission(
    session?.user?.permissions ?? [],
    Permission.VIEW_INVENTORY
  );
  const canViewProductCost = hasPermission(
    session?.user?.permissions ?? [],
    Permission.VIEW_PRODUCT_COST
  );

  const openProduct = useCallback(
    async (productId: string | null | undefined) => {
      if (!productId) return;
      if (!canViewInventory) {
        toast.error("You do not have permission to view product details");
        return;
      }

      setLoadingId(productId);
      try {
        const response = await fetch(`/api/inventory/${productId}`);
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Failed to load product");
        }
        setProduct({
          id: data.id,
          name: data.name,
          description: data.description ?? null,
          sku: data.sku,
          category: data.category,
          price: data.price,
          cost: data.cost ?? null,
          baseUnit: data.baseUnit,
          variations: data.variations,
          stock: data.stock,
          minStock: data.minStock,
          unit: data.unit,
          imageUrl: data.imageUrl ?? null,
          brand: data.brand ?? null,
        });
        setOpen(true);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Failed to load product"
        );
      } finally {
        setLoadingId(null);
      }
    },
    [canViewInventory]
  );

  return {
    canViewInventory,
    canViewProductCost,
    product,
    open,
    setOpen,
    loadingId,
    openProduct,
  };
}
