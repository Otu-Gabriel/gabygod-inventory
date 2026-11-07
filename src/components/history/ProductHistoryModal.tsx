"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProductHistoryPanel } from "@/components/history/ProductHistoryPanel";

interface ProductHistoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productId: string;
  productName: string;
}

export function ProductHistoryModal({
  open,
  onOpenChange,
  productId,
  productName,
}: ProductHistoryModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[min(96vw,72rem)] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
          <DialogTitle>Product history</DialogTitle>
          <DialogDescription>
            Activity for{" "}
            <span className="font-medium text-foreground">{productName}</span>.
            Filter by action, user, or date to analyse changes.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          <ProductHistoryPanel productId={productId} active={open} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
