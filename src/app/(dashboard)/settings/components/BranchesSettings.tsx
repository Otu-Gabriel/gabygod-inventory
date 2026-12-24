"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Plus, Pencil, Trash2, ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";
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
  category: string | null;
  categoryId: string | null;
  categoryName: string;
};

type CategoryGroup = {
  name: string;
  products: Product[];
};

function CategoryAccordion({
  category,
  isFullySelected,
  isPartiallySelected,
  selectedProducts,
  onToggleCategory,
  onToggleProduct,
}: {
  category: CategoryGroup;
  isFullySelected: boolean;
  isPartiallySelected: boolean;
  selectedProducts: Set<string>;
  onToggleCategory: (checked: boolean) => void;
  onToggleProduct: (productId: string, checked: boolean) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-md border">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-sm font-medium hover:bg-muted/50"
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <ChevronDown className="h-4 w-4" />
        ) : (
          <ChevronRight className="h-4 w-4" />
        )}
        <Checkbox
          checked={isFullySelected}
          // @ts-ignore
          indeterminate={isPartiallySelected}
          onCheckedChange={(checked) => onToggleCategory(checked === true)}
          onClick={(e) => e.stopPropagation()}
        />
        <span className="flex-1 text-left">
          {category.name} ({category.products.length})
        </span>
      </button>
      {open ? (
        <div className="space-y-1 border-t px-3 py-2 pl-10">
          {category.products.map((p) => (
            <label
              key={p.id}
              className="flex items-center gap-2 text-sm py-1 cursor-pointer"
            >
              <Checkbox
                checked={selectedProducts.has(p.id)}
                onCheckedChange={(checked) =>
                  onToggleProduct(p.id, checked === true)
                }
              />
              <span className="flex-1 truncate">{p.name}</span>
              <span className="text-xs text-muted-foreground">{p.sku}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function BranchesSettings() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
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

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editSelectedProducts, setEditSelectedProducts] = useState<Set<string>>(
    new Set()
  );
  const [editAssignAll, setEditAssignAll] = useState(true);
  const [editShowProductPicker, setEditShowProductPicker] = useState(false);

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
        category: p.category,
        categoryId: p.categoryId,
        categoryName: p.categoryRecord?.name || p.category || "Uncategorized",
      }));
      setProducts(prods);

      const groups = new Map<string, Product[]>();
      for (const p of prods) {
        const cat = p.categoryName || "Uncategorized";
        if (!groups.has(cat)) groups.set(cat, []);
        groups.get(cat)!.push(p);
      }
      setCategories(
        Array.from(groups.entries()).map(([name, products]) => ({ name, products }))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoadingProducts(false);
    }
  };

  const loadEditProducts = async (branchId: string) => {
    try {
      const res = await fetch(`/api/branches/${branchId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load branch products");
      const visibleIds = new Set<string>(
        (data.products ?? [])
          .filter((p: any) => p.isVisible !== false)
          .map((p: any) => p.productId)
      );

      setEditSelectedProducts(visibleIds);
      setEditAssignAll(visibleIds.size === products.length);
      setEditShowProductPicker(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load branch products");
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if ((createShowProductPicker || editShowProductPicker) && products.length === 0) {
      void loadProducts();
    }
  }, [createShowProductPicker, editShowProductPicker, products.length]);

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
        body.productAssignments = Array.from(createSelectedProducts).map((id) => ({
          productId: id,
          isVisible: true,
        }));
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
      await load();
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

      if (!editAssignAll && editSelectedProducts.size > 0) {
        body.productAssignments = Array.from(editSelectedProducts).map((id) => ({
          productId: id,
          isVisible: true,
        }));
      }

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
      setEditingId(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, branchName: string) => {
    if (!confirm(`Delete branch "${branchName}"? This cannot be undone.`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/branches/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(await readApiError(res, "Failed to delete branch"));
        return;
      }
      toast.success("Branch deleted");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCategory = (
    selected: Set<string>,
    setSelected: (s: Set<string>) => void,
    categoryName: string,
    checked: boolean
  ) => {
    const category = categories.find((c) => c.name === categoryName);
    if (!category) return;
    const newSelected = new Set(selected);
    for (const p of category.products) {
      if (checked) {
        newSelected.add(p.id);
      } else {
        newSelected.delete(p.id);
      }
    }
    setSelected(newSelected);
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

  const isCategoryFullySelected = (categoryName: string, selected: Set<string>) => {
    const category = categories.find((c) => c.name === categoryName);
    if (!category) return false;
    return category.products.every((p) => selected.has(p.id));
  };

  const isCategoryPartiallySelected = (categoryName: string, selected: Set<string>) => {
    const category = categories.find((c) => c.name === categoryName);
    if (!category) return false;
    const selectedCount = category.products.filter((p) => selected.has(p.id)).length;
    return selectedCount > 0 && selectedCount < category.products.length;
  };

  const renderProductPicker = ({
    selected,
    setSelected,
    assignAll,
    setAssignAll,
    showProductPicker,
    setShowProductPicker,
    mode,
  }: {
    selected: Set<string>;
    setSelected: (s: Set<string>) => void;
    assignAll: boolean;
    setAssignAll: (v: boolean) => void;
    showProductPicker: boolean;
    setShowProductPicker: (v: boolean) => void;
    mode: "create" | "edit";
  }) => {
    const categorySelected = (catName: string) =>
      mode === "create"
        ? isCategoryFullySelected(catName, selected)
        : isCategoryFullySelected(catName, selected);
    const categoryPartial = (catName: string) =>
      mode === "create"
        ? isCategoryPartiallySelected(catName, selected)
        : isCategoryPartiallySelected(catName, selected);

    return (
      <div className="space-y-2">
        <Label>Product assignment</Label>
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

        {!assignAll && showProductPicker ? (
          <div className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                Select products ({selected.size} selected)
              </p>
              {loadingProducts ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
            </div>
            {categories.length === 0 && !loadingProducts ? (
              <p className="text-sm text-muted-foreground">No products found</p>
            ) : (
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {categories.map((cat) => (
                  <CategoryAccordion
                    key={cat.name}
                    category={cat}
                    isFullySelected={categorySelected(cat.name)}
                    isPartiallySelected={categoryPartial(cat.name)}
                    selectedProducts={selected}
                    onToggleCategory={(checked) =>
                      handleToggleCategory(
                        selected,
                        setSelected,
                        cat.name,
                        checked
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
        <CardTitle className={dashboardSectionCardTitleClass}>Branches</CardTitle>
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
        ) : (
          <ul className="divide-y rounded-lg border">
            {branches.map((b) => (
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
                        mode: "edit",
                      })}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => void handleUpdate(b.id)}
                        disabled={saving}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingId(null)}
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
                            Default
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
                              void loadProducts();
                              void loadEditProducts(b.id);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={() => void handleDelete(b.id, b.name)}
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

        {canManage ? (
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