"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";
import { dispatchBranchChanged } from "@/lib/branch-events";
import {
  dashboardSectionCardClass,
  dashboardSectionCardTitleClass,
} from "@/lib/dashboard-card";

type Branch = {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  isDefault: boolean;
  isActive: boolean;
};

type Product = {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  branchPrice: number | null;
  category: string | null;
  categoryId: string | null;
  categoryName: string;
};

type CategoryGroup = {
  key: string;
  name: string;
  products: Product[];
};

type ProductBranchOverride = {
  productId: string;
  isVisible?: boolean;
  stock?: number;
  minStock?: number;
  price?: number | null;
};

function groupProductsByCategory(products: Product[]): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();
  for (const product of products) {
    const name = product.categoryName || "Uncategorized";
    const key = product.categoryId ?? `legacy:${product.category ?? "Uncategorized"}`;
    const group = groups.get(key) ?? { key, name, products: [] };
    group.products.push(product);
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
}

function CategoryAccordion({
  category,
  isFullySelected,
  isPartiallySelected,
  selectedProducts,
  productOverrides,
  setProductOverrides,
  onToggleCategory,
  onToggleProduct,
}: {
  category: CategoryGroup;
  isFullySelected: boolean;
  isPartiallySelected: boolean;
  selectedProducts: Set<string>;
  productOverrides: Map<string, ProductBranchOverride>;
  setProductOverrides: (m: Map<string, ProductBranchOverride>) => void;
  onToggleCategory: (checked: boolean) => void;
  onToggleProduct: (productId: string, checked: boolean) => void;
}) {
  const [open, setOpen] = useState(false);

  const handleStockChange = (productId: string, value: string) => {
    const parsed = Number.parseInt(value, 10);
    const num =
      value === "" ? 0 : Math.max(0, Number.isFinite(parsed) ? parsed : 0);
    const current = productOverrides.get(productId);
    const next = new Map(productOverrides);
    next.set(productId, { ...current, productId, stock: num });
    setProductOverrides(next);
  };

  const handlePriceChange = (productId: string, value: string) => {
    const parsed = Number.parseFloat(value);
    const num =
      value === "" ? null : Math.max(0, Number.isFinite(parsed) ? parsed : 0);
    const current = productOverrides.get(productId);
    const next = new Map(productOverrides);
    next.set(productId, { ...current, productId, price: num });
    setProductOverrides(next);
  };

  return (
    <div className="rounded-md border">
      <div className="flex items-center gap-2 px-3 py-2 text-sm font-medium hover:bg-muted/50">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          {open ? (
            <ChevronDown className="h-4 w-4 shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0" />
          )}
          <span className="truncate">
            {category.name} ({category.products.length})
          </span>
        </button>
        <Checkbox
          checked={
            isPartiallySelected ? "indeterminate" : isFullySelected
          }
          onCheckedChange={(checked) => onToggleCategory(checked !== false)}
          aria-label={`Toggle all products in ${category.name}`}
        />
      </div>
      {open ? (
        <div className="overflow-x-auto border-t px-3 py-2">
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Product</th>
                <th className="py-2 pr-3 font-medium">SKU</th>
                <th className="py-2 pr-3 text-center font-medium">Visible</th>
                <th className="py-2 pr-3 text-right font-medium">Stock</th>
                <th className="py-2 text-right font-medium">Price</th>
              </tr>
            </thead>
            <tbody>
              {category.products.map((p) => {
                const override = productOverrides.get(p.id);
                const effectivePrice =
                  override && "price" in override
                    ? override.price ?? p.price
                    : p.branchPrice ?? p.price;
                const effectiveStock = override?.stock ?? p.stock;
                return (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="max-w-64 truncate py-2 pr-3">{p.name}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{p.sku}</td>
                    <td className="py-2 pr-3 text-center">
                      <Checkbox
                        checked={selectedProducts.has(p.id)}
                        onCheckedChange={(checked) =>
                          onToggleProduct(p.id, checked === true)
                        }
                        aria-label={`Visible in this branch: ${p.name}`}
                      />
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      <Input
                        type="number"
                        min="0"
                        value={String(effectiveStock)}
                        onChange={(e) =>
                          handleStockChange(p.id, e.target.value)
                        }
                        aria-label={`Branch stock: ${p.name}`}
                        className="ml-auto h-8 max-w-24 px-2"
                      />
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={String(effectivePrice)}
                        onChange={(e) =>
                          handlePriceChange(p.id, e.target.value)
                        }
                        aria-label={`Branch price: ${p.name}`}
                        className="ml-auto h-8 max-w-28 px-2"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

export function BranchesSettings({
  initialEditBranchId,
  standalone = false,
  standaloneCreate = false,
}: {
  initialEditBranchId?: string;
  standalone?: boolean;
  standaloneCreate?: boolean;
} = {}) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(!standalone);
  const [saving, setSaving] = useState(false);
  const [canManage, setCanManage] = useState(false);

  // Create form
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");

  // Create product assignment
  const [createSelectedProducts, setCreateSelectedProducts] = useState<Set<string>>(
    new Set()
  );
  const [createProductOverrides, setCreateProductOverrides] = useState<Map<string, ProductBranchOverride>>(
    new Map()
  );

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(
    standalone ? initialEditBranchId ?? null : null
  );
  const [editName, setEditName] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editSelectedProducts, setEditSelectedProducts] = useState<Set<string>>(
    new Set()
  );
  const [editShowProductPicker, setEditShowProductPicker] = useState(false);
  const [editProductOverrides, setEditProductOverrides] = useState<Map<string, ProductBranchOverride>>(
    new Map()
  );
  const [editProductsLoaded, setEditProductsLoaded] = useState(false);
  const [editProductSearch, setEditProductSearch] = useState("");
  const [editCategoryFilter, setEditCategoryFilter] = useState("all");
  const [createProductSearch, setCreateProductSearch] = useState("");
  const [createCategoryFilter, setCreateCategoryFilter] = useState("all");

  // Products
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryGroup[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productsLoaded, setProductsLoaded] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/branches");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load branches");
      setBranches(data.branches ?? []);
      setCanManage(Boolean(data.canManageBranches));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load branches");
    } finally {
      setLoading(false);
    }
  };

  const loadProducts = async () => {
    try {
      setLoadingProducts(true);
      setProductsLoaded(false);
      const firstResponse = await fetch(
        "/api/inventory?fields=lite&limit=500&page=1",
        { cache: "no-store" }
      );
      const firstPage = await firstResponse.json();
      if (!firstResponse.ok) {
        throw new Error(firstPage.error || "Failed to load products");
      }
      const totalPages = firstPage.pagination?.totalPages ?? 1;
      const remainingPages = await Promise.all(
        Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
          fetch(
            `/api/inventory?fields=lite&limit=500&page=${index + 2}`,
            { cache: "no-store" }
          ).then(async (response) => {
            const page = await response.json();
            if (!response.ok) {
              throw new Error(page.error || "Failed to load products");
            }
            return page.products ?? [];
          })
        )
      );
      const allProducts = [
        ...(firstPage.products ?? []),
        ...remainingPages.flat(),
      ];
      const prods: Product[] = allProducts.map((p: any) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        price: p.price,
        stock: 0,
        branchPrice: null,
        category: p.category,
        categoryId: p.categoryId,
        categoryName: p.categoryRecord?.name || p.category || "Uncategorized",
      }));
      setProducts(prods);

      setCategories(groupProductsByCategory(prods));
      setProductsLoaded(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoadingProducts(false);
    }
  };

  const loadEditProducts = async (branchId: string) => {
    try {
      setLoadingProducts(true);
      setEditProductsLoaded(false);
      setEditShowProductPicker(false);
      setEditSelectedProducts(new Set());
      setEditProductOverrides(new Map());
      const res = await fetch(`/api/branches/${branchId}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load branch products");
      setEditName(data.branch.name);
      setEditAddress(data.branch.address ?? "");
      if (standalone) {
        setBranches([data.branch]);
      }
      const branchProducts = (data.products ?? []) as Array<{
        productId: string;
        productName: string;
        sku: string;
        category: string | null;
        categoryId: string | null;
        categoryName: string;
        catalogPrice: number;
        effectivePrice: number;
        isVisible: boolean;
        stock: number;
        minStock: number;
        price: number | null;
      }>;
      const branchProds: Product[] = branchProducts.map((product) => ({
        id: product.productId,
        name: product.productName,
        sku: product.sku,
        category: product.category,
        categoryId: product.categoryId,
        categoryName: product.categoryName,
        price: product.catalogPrice,
        stock: product.stock,
        branchPrice: product.price,
      }));
      setProducts(branchProds);
      setCategories(groupProductsByCategory(branchProds));
      const visibleIds = new Set(
        branchProducts.filter((p) => p.isVisible).map((p) => p.productId)
      );

      const overrides = new Map<string, ProductBranchOverride>();
      for (const p of branchProducts) {
        overrides.set(p.productId, {
          productId: p.productId,
          stock: p.stock,
          minStock: p.minStock,
          price: p.price,
        });
      }

      setEditSelectedProducts(visibleIds);
      setEditProductOverrides(overrides);
      setEditShowProductPicker(true);
      setEditProductsLoaded(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load branch products");
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    if (standaloneCreate) {
      setCanManage(true);
      setLoading(false);
    } else if (standalone && initialEditBranchId) {
      void loadEditProducts(initialEditBranchId).finally(() => setLoading(false));
    } else if (!standalone) {
      void load();
    }
  }, []);

  useEffect(() => {
    if (standalone || !initialEditBranchId || editingId) return;
    const branch = branches.find((item) => item.id === initialEditBranchId);
    if (!branch) return;
    setEditingId(branch.id);
    setEditName(branch.name);
    setEditAddress(branch.address ?? "");
    void loadEditProducts(branch.id);
  }, [branches, editingId, initialEditBranchId, standalone]);

  useEffect(() => {
    if (standaloneCreate && products.length === 0) {
      void loadProducts();
    }
  }, [products.length, standaloneCreate]);

  const notifyBranchChanged = () => {
    dispatchBranchChanged();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        address: address.trim() || null,
      };

      if (products.length > 0) {
        body.productAssignments = products.map(({ id }) => {
          const override = createProductOverrides.get(id);
          return {
            productId: id,
            isVisible: createSelectedProducts.has(id),
            stock: override?.stock ?? 0,
            minStock: override?.minStock ?? 0,
            price: override?.price ?? null,
          };
        });
      } else if (loadingProducts) {
        toast.error("Wait for products to finish loading before saving.");
        setSaving(false);
        return;
      }

      const res = await fetch("/api/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        toast.error(await readApiError(res, "Failed to create branch"));
        return;
      }
      toast.success("Branch created");
      notifyBranchChanged();
      if (standaloneCreate) {
        window.location.href = "/branches";
        return;
      }
      setName("");
      setAddress("");
      setCreateSelectedProducts(new Set());
      setCreateProductOverrides(new Map());
      setCreateProductSearch("");
      setCreateCategoryFilter("all");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create branch");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (id: string) => {
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        name: editName.trim(),
        address: editAddress.trim() || null,
      };

      body.productAssignments = products.map((product) => {
        const override = editProductOverrides.get(product.id);
        return {
          productId: product.id,
          isVisible: editSelectedProducts.has(product.id),
          stock: override?.stock ?? product.stock,
          minStock: override?.minStock ?? 0,
          price:
            override && "price" in override
              ? override.price ?? null
              : product.branchPrice,
        };
      });

      const res = await fetch(`/api/branches/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        toast.error(await readApiError(res, "Failed to update branch"));
        return;
      }
      toast.success("Branch updated");
      if (standalone || standaloneCreate) {
        window.location.href = "/branches";
        return;
      }
      setEditingId(null);
      await load();
      notifyBranchChanged();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update branch"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (id: string, branchName: string) => {
    if (
      !confirm(
        `Deactivate branch "${branchName}"? Users assigned to this branch will lose access to it.`
      )
    )
      return;
    setSaving(true);
    try {
      const res = await fetch(`/api/branches/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deactivate" }),
      });
      if (!res.ok) {
        toast.error(await readApiError(res, "Failed to deactivate branch"));
        return;
      }
      toast.success("Branch deactivated");
      await load();
      notifyBranchChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, branchName: string) => {
    if (
      !confirm(
        `Delete branch "${branchName}"? This cannot be undone. If it has sales or expenses, deactivate it instead.`
      )
    )
      return;
    setSaving(true);
    try {
      const res = await fetch(`/api/branches/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.canDeactivate) {
          const shouldDeactivate = confirm(
            `${data.error}\n\nDo you want to deactivate this branch instead?`
          );
          if (shouldDeactivate) {
            await handleDeactivate(id, branchName);
          }
        } else {
          toast.error(data.error || "Failed to delete branch");
        }
        return;
      }
      toast.success("Branch deleted");
      await load();
      notifyBranchChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleProduct = (
    selected: Set<string>,
    setSelected: (s: Set<string>) => void,
    productId: string,
    checked: boolean
  ) => {
    const newSelected = new Set(selected);
    if (checked) {
      newSelected.add(productId);
    } else {
      newSelected.delete(productId);
    }
    setSelected(newSelected);
  };

  const renderProductPicker = ({
    selected,
    setSelected,
    showProductPicker,
    productOverrides,
    setProductOverrides,
    mode,
  }: {
    selected: Set<string>;
    setSelected: (s: Set<string>) => void;
    showProductPicker: boolean;
    productOverrides: Map<string, ProductBranchOverride>;
    setProductOverrides: (m: Map<string, ProductBranchOverride>) => void;
    mode: "create" | "edit";
  }) => {
    const productSearch =
      mode === "edit" ? editProductSearch : createProductSearch;
    const categoryFilter =
      mode === "edit" ? editCategoryFilter : createCategoryFilter;
    const visibleCategories = categories
      .filter(
        (category) =>
          categoryFilter === "all" || category.key === categoryFilter
      )
      .map((category) => ({
        ...category,
        products: category.products.filter((product) => {
          const query = productSearch.trim().toLowerCase();
          return (
            !query ||
            product.name.toLowerCase().includes(query) ||
            product.sku.toLowerCase().includes(query)
          );
        }),
      }))
      .filter((category) => category.products.length > 0);

    return (
      <div className="space-y-2">
        <Label>{mode === "edit" ? "Branch products" : "Product assignment"}</Label>
        {mode === "edit" || mode === "create" ? (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_15rem]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={productSearch}
                onChange={(event) =>
                  mode === "edit"
                    ? setEditProductSearch(event.target.value)
                    : setCreateProductSearch(event.target.value)
                }
                placeholder="Search product name or SKU"
                className="pl-9"
                aria-label={`Search ${mode === "edit" ? "branch" : "new branch"} products`}
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(event) =>
                mode === "edit"
                  ? setEditCategoryFilter(event.target.value)
                  : setCreateCategoryFilter(event.target.value)
              }
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              aria-label="Filter products by category"
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category.key} value={category.key}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {mode === "edit" && loadingProducts && !showProductPicker ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading branch products…
          </div>
        ) : null}
        {showProductPicker ? (
          <div className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                {mode === "edit"
                  ? `Products (${selected.size} visible in this branch)`
                  : `Select products (${selected.size} selected)`}
              </p>
              {mode === "create" ? (
                <label className="flex items-center gap-2 text-sm font-normal">
                  <Checkbox
                    checked={
                      selected.size === 0
                        ? false
                        : selected.size === products.length
                          ? true
                          : "indeterminate"
                    }
                    onCheckedChange={(checked) =>
                      setSelected(
                        checked === true
                          ? new Set(products.map((product) => product.id))
                          : new Set()
                      )
                    }
                    aria-label="Select all products for this branch"
                  />
                  Select all
                </label>
              ) : null}
              {loadingProducts ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
            </div>
            {visibleCategories.length === 0 && !loadingProducts ? (
              <p className="text-sm text-muted-foreground">
                {(productSearch || categoryFilter !== "all")
                  ? "No products match these filters."
                  : "No products found"}
              </p>
            ) : (
              <div className="space-y-1">
                {visibleCategories.map((cat) => (
                  <CategoryAccordion
                    key={cat.key}
                    category={cat}
                    isFullySelected={cat.products.every((product) =>
                      selected.has(product.id)
                    )}
                    isPartiallySelected={
                      cat.products.some((product) => selected.has(product.id)) &&
                      !cat.products.every((product) => selected.has(product.id))
                    }
                    selectedProducts={selected}
                    productOverrides={productOverrides}
                    setProductOverrides={setProductOverrides}
                    onToggleCategory={(checked) =>
                      setSelected(
                        new Set([
                          ...Array.from(selected).filter(
                            (id) => !cat.products.some((product) => product.id === id)
                          ),
                          ...(checked
                            ? cat.products.map((product) => product.id)
                            : []),
                        ])
                      )
                    }
                    onToggleProduct={(productId, checked) =>
                      handleToggleProduct(selected, setSelected, productId, checked)
                    }
                  />
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <Card className={dashboardSectionCardClass}>
      <CardHeader>
        <div className="flex items-center gap-3">
          {standalone || standaloneCreate ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                window.location.href = "/branches";
              }}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to branches
            </Button>
          ) : null}
          <CardTitle className={dashboardSectionCardTitleClass}>
            {standaloneCreate
              ? "Create Branch"
              : standalone
                ? "Edit Branch"
                : "Branches"}
          </CardTitle>
        </div>
        <p className="text-sm text-muted-foreground">
          Each branch has its own stock and optional prices. Catalog (SKU, name)
          is shared across the business. You can control which products are visible
          in each branch.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading branches…
          </div>
        ) : standaloneCreate ? (
          <form onSubmit={handleCreate} className="space-y-5">
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="branch-name">Name</Label>
                <Input
                  id="branch-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Accra Main"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-address">Address (optional)</Label>
                <Input
                  id="branch-address"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="Street, city"
                />
              </div>
            </div>
            {renderProductPicker({
              selected: createSelectedProducts,
              setSelected: setCreateSelectedProducts,
              showProductPicker: true,
              productOverrides: createProductOverrides,
              setProductOverrides: setCreateProductOverrides,
              mode: "create",
            })}
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={saving || loadingProducts || !productsLoaded}
              >
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                Create branch
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  window.location.href = "/branches";
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : standalone &&
          !branches.some((branch) => branch.id === initialEditBranchId) ? (
          <p className="text-sm text-muted-foreground">Branch not found.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {!standaloneCreate && branches
              .filter((branch) => !standalone || branch.id === initialEditBranchId)
              .map((b) => (
              <li
                key={b.id}
                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                {editingId === b.id ? (
                  <div className="grid flex-1 gap-3 xl:grid-cols-[minmax(18rem,0.7fr)_minmax(0,1.3fr)]">
                    <div className="grid content-start gap-2 lg:grid-cols-2">
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Branch name"
                      />
                      <Input
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        placeholder="Address (optional)"
                      />
                    </div>
                    <div className="min-w-0">
                      {renderProductPicker({
                        selected: editSelectedProducts,
                        setSelected: setEditSelectedProducts,
                        showProductPicker: editShowProductPicker,
                        productOverrides: editProductOverrides,
                        setProductOverrides: setEditProductOverrides,
                        mode: "edit",
                      })}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => void handleUpdate(b.id)}
                        disabled={saving || loadingProducts || !editProductsLoaded}
                      >
                        Save Changes
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (standalone) {
                            window.location.href = "/branches";
                          } else {
                            setEditingId(null);
                          }
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="font-medium">
                        {b.name}
                        {b.isDefault ? (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            (Main)
                          </span>
                        ) : null}
                      </p>
                      {b.address ? (
                        <p className="text-xs text-muted-foreground">{b.address}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      {!b.isActive ? (
                        <span className="text-xs text-amber-600">Inactive</span>
                      ) : null}
                      {canManage && !b.isDefault ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingId(b.id);
                              setEditName(b.name);
                              setEditAddress(b.address ?? "");
                              void loadEditProducts(b.id);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={() => void handleDeactivate(b.id, b.name)}
                            disabled={saving}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </>
                )}
              </li>
              ))}
          </ul>
        )}

        {canManage && !standalone && !standaloneCreate ? (
          <Button asChild>
            <Link href="/branches/create">
              <Plus className="mr-2 h-4 w-4" />
              Add branch
            </Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}