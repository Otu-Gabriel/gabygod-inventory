"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ArrowLeft, ChevronDown, ChevronRight, Search } from "lucide-react";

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
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [openCategories, setOpenCategories] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/branches/${branchId}/detail`,
        );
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

  const filteredCategories = useMemo(
    () =>
      (data?.categories ?? [])
        .filter(
          (category) =>
            categoryFilter === "all" ||
            category.categoryName === categoryFilter
        )
        .map((category) => ({
          ...category,
          products: category.products.filter((product) => {
            const query = search.trim().toLowerCase();
            const matchesSearch =
              !query ||
              product.productName.toLowerCase().includes(query) ||
              product.sku.toLowerCase().includes(query);
            return matchesSearch && product.isVisible;
          }),
        }))
        .filter((category) => category.products.length > 0),
    [data, categoryFilter, search]
  );

  if (loading) {
    return (
      <div className="space-y-3 p-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            window.location.href = "/branches";
          }}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to branches
        </Button>
        <p className="text-muted-foreground">Loading…</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-3 p-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            window.location.href = "/branches";
          }}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to branches
        </Button>
        <p className="text-destructive">{error}</p>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => {
              window.location.href = "/branches";
            }}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to branches
          </Button>
          <CardTitle className="flex items-center gap-2">
            {data.branch.name}
            {data.branch.isDefault && <Badge variant="secondary">Main</Badge>}
            {!data.branch.isActive && <Badge variant="outline">Inactive</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">Code:</span>{" "}
            {data.branch.code || "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Address:</span>{" "}
            {data.branch.address || "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Visible products:</span>{" "}
            {data.visibleProducts}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-3 pt-4 sm:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search product name or SKU"
              className="pl-9"
              aria-label="Search branch products"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {data.categories.map((category) => (
              <option
                key={category.categoryId ?? category.categoryName}
                value={category.categoryName}
              >
                {category.categoryName}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {filteredCategories.map((cat) => {
        const isOpen = openCategories.has(cat.categoryName);
        return (
          <Card key={cat.categoryId ?? cat.categoryName}>
            <CardHeader className="py-3">
              <button
                type="button"
                className="flex w-full items-center gap-2 text-left"
                aria-expanded={isOpen}
                onClick={() =>
                  setOpenCategories((current) => {
                    const next = new Set(current);
                    if (next.has(cat.categoryName)) next.delete(cat.categoryName);
                    else next.add(cat.categoryName);
                    return next;
                  })
                }
              >
                {isOpen ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                <span className="text-base font-semibold leading-none tracking-tight">
                  {cat.categoryName} ({cat.products.length})
                </span>
              </button>
            </CardHeader>
            {isOpen ? (
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-2 pr-4">Product</th>
                        <th className="py-2 pr-4">SKU</th>
                        <th className="py-2 pr-4">Stock</th>
                        <th className="py-2 pr-4">Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cat.products.map((p) => (
                        <tr key={p.productId} className="border-b last:border-0">
                          <td className="py-2 pr-4">{p.productName}</td>
                          <td className="py-2 pr-4 text-muted-foreground">{p.sku}</td>
                          <td className="py-2 pr-4">{p.stock}</td>
                          <td className="py-2 pr-4">{p.effectivePrice}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            ) : null}
          </Card>
        );
      })}
      {filteredCategories.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No products match these filters.
        </p>
      ) : null}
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
