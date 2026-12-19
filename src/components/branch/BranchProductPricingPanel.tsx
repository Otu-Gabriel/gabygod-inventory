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
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCurrency } from "@/hooks/useCurrency";

export function BranchProductPricingPanel({
  productId,
  catalogPrice,
}: {
  productId: string;
  catalogPrice: number;
}) {
  const formatCurrency = useCurrency();
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>(
    []
  );
  const [branchId, setBranchId] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [minStock, setMinStock] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/branches/active");
      const data = await res.json();
      if (res.ok) {
        setBranches(data.branches ?? []);
        setBranchId(data.activeBranchId ?? data.branches?.[0]?.id ?? "");
      }
    })();
  }, []);

  useEffect(() => {
    if (!branchId || !productId) return;
    void (async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/branches/products/${productId}?branchId=${encodeURIComponent(branchId)}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load");
        const p = data.product;
        setPrice(
          data.overrides?.price != null
            ? String(data.overrides.price)
            : String(p.price ?? catalogPrice)
        );
        setStock(String(p.stock ?? 0));
        setMinStock(String(p.minStock ?? 0));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load branch data");
      } finally {
        setLoading(false);
      }
    })();
  }, [branchId, productId, catalogPrice]);

  const save = async () => {
    if (!branchId) return;
    setSaving(true);
    try {
      const parsedPrice = parseFloat(price);
      const res = await fetch(`/api/branches/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          price: Number.isFinite(parsedPrice) ? parsedPrice : undefined,
          stock: parseInt(stock, 10) || 0,
          minStock: parseInt(minStock, 10) || 0,
          clearVariationsOverride: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      toast.success("Branch pricing saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const resetPrice = async () => {
    if (!branchId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/branches/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          clearPriceOverride: true,
          clearVariationsOverride: true,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to reset");
      }
      setPrice(String(catalogPrice));
      toast.success("Using catalog default price on this branch");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reset");
    } finally {
      setSaving(false);
    }
  };

  if (branches.length === 0) return null;

  return (
    <div className="space-y-3 rounded-lg border bg-muted/10 p-3">
      <div>
        <p className="text-sm font-medium">Branch stock &amp; price</p>
        <p className="text-xs text-muted-foreground">
          Default catalog price: {formatCurrency(catalogPrice)}. Override per branch if needed.
        </p>
      </div>
      <div className="space-y-2">
        <Label>Branch</Label>
        <Select value={branchId} onValueChange={setBranchId}>
          <SelectTrigger>
            <SelectValue placeholder="Select branch" />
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
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label>Price</Label>
            <Input
              type="number"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>Stock</Label>
            <Input
              type="number"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>Min stock</Label>
            <Input
              type="number"
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
            />
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => void save()} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save branch"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void resetPrice()}
          disabled={saving}
        >
          Use catalog price
        </Button>
      </div>
    </div>
  );
}