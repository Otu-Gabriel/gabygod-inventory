"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";
import { useBranch } from "@/components/branch/BranchProvider";

type Branch = { id: string; name: string };
type ProductOption = { id: string; name: string; sku: string };

export function StockTransferDialog({
  children,
  onSuccess,
}: {
  children: ReactNode;
  onSuccess?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [fromBranchId, setFromBranchId] = useState("");
  const [toBranchId, setToBranchId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const { branches: ctxBranches, activeBranchId: ctxActiveBranchId } = useBranch();

  useEffect(() => {
    if (!open) return;
    void (async () => {
      const productRes = await fetch("/api/inventory?fields=lite&limit=500");
      const productData = await productRes.json();
      if (productRes.ok) {
        setProducts(productData.products ?? []);
      }
      const branchList = ctxBranches.map((b) => ({ id: b.id, name: b.name }));
      setBranches(branchList);
      if (ctxActiveBranchId && ctxActiveBranchId !== "all") {
        setFromBranchId(ctxActiveBranchId);
      } else if (branchList.length > 0) {
        setFromBranchId(branchList[0].id);
      }
    })();
  }, [open, ctxBranches, ctxActiveBranchId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(quantity, 10);
    if (!toBranchId || !productId || !Number.isFinite(qty) || qty <= 0) {
      toast.error("Choose destination, product, and a valid quantity");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/inventory/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromBranchId: fromBranchId || undefined,
          toBranchId,
          productId,
          quantity: qty,
          note: note.trim() || null,
        }),
      });
      if (!res.ok) {
        toast.error(await readApiError(res, "Transfer failed"));
        return;
      }
      toast.success("Stock transferred");
      setOpen(false);
      setQuantity("");
      setNote("");
      setProductId("");
      onSuccess?.();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Transfer stock</DialogTitle>
          <DialogDescription>
            Move units between branches. Catalog totals update automatically.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>From branch</Label>
            <Select value={fromBranchId} onValueChange={setFromBranchId}>
              <SelectTrigger>
                <SelectValue placeholder="Active branch" />
              </SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>To branch</Label>
            <Select value={toBranchId} onValueChange={setToBranchId}>
              <SelectTrigger>
                <SelectValue placeholder="Select destination" />
              </SelectTrigger>
              <SelectContent>
                {branches
                  .filter((b) => b.id !== fromBranchId)
                  .map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Product</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger>
                <SelectValue placeholder="Select product" />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="transfer-qty">Quantity (base units)</Label>
            <Input
              id="transfer-qty"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="transfer-note">Note (optional)</Label>
            <Textarea
              id="transfer-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={loading} className="gap-2">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRightLeft className="h-4 w-4" />
              )}
              Transfer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}