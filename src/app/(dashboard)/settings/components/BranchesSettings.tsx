"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
  mode,
}: {
  category: CategoryGroup;
  isFullySelected: boolean;
  isPartiallySelected: boolean;
  selectedProducts: Set<string>;
  productOverrides: Map<string, ProductBranchOverride>;
  setProductOverrides: (m: Map<string, ProductBranchOverride>) => void;
  onToggleCategory: (checked: boolean) => void;
  onToggleProduct: (productId: string, checked: boolean) => void;
  mode: "create" | "edit";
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
                const override =
                  mode === "create" ? productOverrides.get(p.id) : undefined;
                const effectivePrice =
                  override?.price ?? p.branchPrice ?? p.price;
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
                      {mode === "edit" ? (
                        effectiveStock
                      ) : (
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
                      )}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {mode === "edit" ? (
                        effectivePrice.toFixed(2)
                      ) : (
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
                      )}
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
}: {
  initialEditBranchId?: string;
  standalone?: boolean;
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
  const [createAssignAll, setCreateAssignAll] = useState(true);
  const [createShowProductPicker, setCreateShowProductPicker] = useState(false);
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
  const [editAssignAll, setEditAssignAll] = useState(true);
  const [editShowProductPicker, setEditShowProductPicker] = useState(false);
  const [editProductOverrides, setEditProductOverrides] = useState<Map<string, ProductBranchOverride>>(
    new Map()
  );
  const [editProductsLoaded, setEditProductsLoaded] = useState(false);
  const [editProductSearch, setEditProductSearch] = useState("");
  const [editCategoryFilter, setEditCategoryFilter] = useState("all");

  // Products
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryGroup[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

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
      const res = await fetch("/api/inventory?fields=lite&limit=1000");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load products");
      const prods: Product[] = (data.products ?? []).map((p: any) => ({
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
      setEditAssignAll(false);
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
    if (standalone && initialEditBranchId) {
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
    if (createShowProductPicker && products.length === 0) {
      void loadProducts();
    }
  }, [createShowProductPicker, products.length]);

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

      if (!createAssignAll && createSelectedProducts.size > 0) {
        body.productAssignments = Array.from(createSelectedProducts).map((id) => {
          const override = createProductOverrides.get(id);
          return {
            productId: id,
            isVisible: true,
            stock: override?.stock,
            minStock: override?.minStock,
            price: override?.price ?? null,
          };
        });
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
      setName("");
      setAddress("");
      setCreateSelectedProducts(new Set());
      setCreateAssignAll(true);
      setCreateShowProductPicker(false);
      setCreateProductOverrides(new Map());
      await load();
      notifyBranchChanged();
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
        return {
          productId: product.id,
          isVisible: editSelectedProducts.has(product.id),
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
      if (standalone) {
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
    assignAll,
    setAssignAll,
    showProductPicker,
    setShowProductPicker,
    productOverrides,
    setProductOverrides,
    mode,
  }: {
    selected: Set<string>;
    setSelected: (s: Set<string>) => void;
    assignAll: boolean;
    setAssignAll: (v: boolean) => void;
    showProductPicker: boolean;
    setShowProductPicker: (v: boolean) => void;
    productOverrides: Map<string, ProductBranchOverride>;
    setProductOverrides: (m: Map<string, ProductBranchOverride>) => void;
    mode: "create" | "edit";
  }) => {
    const visibleCategories =
      mode === "edit"
        ? categories
            .filter(
              (category) =>
                editCategoryFilter === "all" ||
                category.key === editCategoryFilter
            )
            .map((category) => ({
              ...category,
              products: category.products.filter((product) => {
                const query = editProductSearch.trim().toLowerCase();
                return (
                  !query ||
                  product.name.toLowerCase().includes(query) ||
                  product.sku.toLowerCase().includes(query)
                );
              }),
            }))
            .filter((category) => category.products.length > 0)
        : categories;

    return (
      <div className="space-y-2">
        <Label>{mode === "edit" ? "Branch products" : "Product assignment"}</Label>
        {mode === "edit" ? (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_15rem]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={editProductSearch}
                onChange={(event) => setEditProductSearch(event.target.value)}
                placeholder="Search product name or SKU"
                className="pl-9"
                aria-label="Search branch products"
              />
            </div>
            <select
              value={editCategoryFilter}
              onChange={(event) => setEditCategoryFilter(event.target.value)}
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
        {mode === "create" ? (
          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={`assignMode-${mode}`}
                checked={assignAll}
                onChange={() => setAssignAll(true)}
              />
              All products (default — zero stock, catalog price)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={`assignMode-${mode}`}
                checked={!assignAll}
                onChange={() => {
                  setAssignAll(false);
                  setShowProductPicker(true);
                }}
              />
              Select products
            </label>
          </div>
        ) : null}

        {(mode === "edit" || !assignAll) && showProductPicker ? (
          <div className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                {mode === "edit"
                  ? `Products (${selected.size} visible in this branch)`
                  : `Select products (${selected.size} selected)`}
              </p>
              {loadingProducts ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
            </div>
            {visibleCategories.length === 0 && !loadingProducts ? (
              <p className="text-sm text-muted-foreground">
                {mode === "edit" && (editProductSearch || editCategoryFilter !== "all")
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
                    mode={mode}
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
          {standalone ? (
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
            {standalone ? "Edit Branch" : "Branches"}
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
        ) : standalone &&
          !branches.some((branch) => branch.id === initialEditBranchId) ? (
          <p className="text-sm text-muted-foreground">Branch not found.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {branches
              .filter((branch) => !standalone || branch.id === initialEditBranchId)
              .map((b) => (
              <li
                key={b.id}
                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                {editingId === b.id ? (
                  <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                    <div className="flex-1 flex-col gap-2">
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="sm:max-w-xs"
                        placeholder="Branch name"
                      />
                      <Input
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="sm:max-w-xs"
                        placeholder="Address (optional)"
                      />
                      {renderProductPicker({
                        selected: editSelectedProducts,
                        setSelected: setEditSelectedProducts,
                        assignAll: editAssignAll,
                        setAssignAll: setEditAssignAll,
                        showProductPicker: editShowProductPicker,
                        setShowProductPicker: setEditShowProductPicker,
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

        {canManage && !standalone ? (
          <form onSubmit={handleCreate} className="space-y-4 rounded-lg border p-4">
            <p className="text-sm font-medium">Add branch</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="branch-name">Name</Label>
                <Input
                  id="branch-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Accra Main"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-address">Address (optional)</Label>
                <Input
                  id="branch-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, city"
                />
              </div>
            </div>

            {renderProductPicker({
              selected: createSelectedProducts,
              setSelected: setCreateSelectedProducts,
              assignAll: createAssignAll,
              setAssignAll: setCreateAssignAll,
              showProductPicker: createShowProductPicker,
              setShowProductPicker: setCreateShowProductPicker,
              productOverrides: createProductOverrides,
              setProductOverrides: setCreateProductOverrides,
              mode: "create",
            })}

            <Button type="submit" disabled={saving} className="gap-2">
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Create branch
            </Button>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}