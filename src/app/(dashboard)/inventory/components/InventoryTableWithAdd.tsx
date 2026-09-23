"use client";

import { InventoryTable } from "./InventoryTable";
import { AddItemModal } from "./AddItemModal";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import {
  dashboardPageHeaderClass,
  dashboardPageHeaderActionsClass,
} from "@/lib/dashboard-card";

interface InventoryTableWithAddButtonProps {
  canCreate: boolean;
  canViewProductCost: boolean;
  canEditProductCost: boolean;
  initialData?: {
    products: unknown[];
    pagination?: {
      total?: number;
      totalPages?: number;
    };
    categories?: string[];
  } | null;
}

export function InventoryTableWithAddButton({
  canCreate,
  canViewProductCost,
  canEditProductCost,
  initialData,
}: InventoryTableWithAddButtonProps) {
  const refreshTable = () => {
    (
      window as unknown as { refreshInventoryTable?: () => void }
    ).refreshInventoryTable?.();
  };

  return (
    <>
      <div className={`${dashboardPageHeaderClass} mb-6`}>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          Inventory
        </h1>
          <p className="text-muted-foreground">Manage your product inventory</p>
        </div>
        {canCreate && (
          <div className={dashboardPageHeaderActionsClass}>
          <AddItemModal
            onSuccess={refreshTable}
            canEditProductCost={canEditProductCost}
          >
            <Button className="w-full sm:w-auto">
              <Plus className="mr-2 h-4 w-4" />
              Add Item
            </Button>
          </AddItemModal>
          </div>
        )}
      </div>
      <InventoryTable
        canViewProductCost={canViewProductCost}
        canEditProductCost={canEditProductCost}
        initialData={initialData as never}
      />
    </>
  );
}
