"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface Product {
  productId: string;
  productName: string;
  sku: string;
  catalogPrice: number;
  isVisible: boolean;
  stock: number;
  minStock: number;
  branchPrice: number | null;
  effectivePrice: number;
}

interface Category {
  categoryId: string | null;
  categoryName: string;
  products: Product[];
}

interface BranchDetail {
  branch: {
    id: string;
    name: string;
    code: string | null;
    address: string | null;
    isDefault: boolean;
    isActive: boolean;
    createdAt: string;
  };
  categories: Category[];
  totalProducts: number;
  visibleProducts: number;
}

export function BranchViewPage({ branchId }: { branchId: string }) {
  const [data, setData] = useState<BranchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/branches/${branchId}/detail`);
        if (!res.ok) throw new Error(await res.text());
        const json = await res.json();
        if (!cancelled) setData(json);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [branchId]);

  if (loading) return <div className="p-4 text-muted-foreground">Loading…</div>;
  if (error) return <div className="p-4 text-destructive">{error}</div>;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {data.branch.name}
            {data.branch.isDefault && <Badge variant="secondary">Main</Badge>}
            {!data.branch.isActive && <Badge variant="outline">Inactive</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p>
            <span className="text-muted-foreground">Code:</span> {data.branch.code || "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Address:</span> {data.branch.address || "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Products:</span> {data.visibleProducts} visible /{" "}
            {data.totalProducts} total
          </p>
        </CardContent>
      </Card>

      {data.categories.map((cat) => (
        <Card key={cat.categoryName}>
          <CardHeader>
            <CardTitle className="text-base">{cat.categoryName}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">Product</th>
                    <th className="py-2 pr-4">SKU</th>
                    <th className="py-2 pr-4">Visible</th>
                    <th className="py-2 pr-4">Stock</th>
                    <th className="py-2 pr-4">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {cat.products.map((p) => (
                    <tr key={p.productId} className="border-b last:border-0">
                      <td className="py-2 pr-4">{p.productName}</td>
                      <td className="py-2 pr-4 text-muted-foreground">{p.sku}</td>
                      <td className="py-2 pr-4">{p.isVisible ? "Yes" : "No"}</td>
                      <td className="py-2 pr-4">{p.stock}</td>
                      <td className="py-2 pr-4">{p.effectivePrice}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ))}
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={() => {
            window.location.href = `/branches/${branchId}/edit`;
          }}
        >
          Edit Branch
        </Button>
      </div>
    </div>
  );
}
