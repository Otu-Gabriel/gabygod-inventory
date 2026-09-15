"use client";

import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { readApiError } from "@/lib/api-errors";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";

export interface CategoryOption {
  id: string;
  name: string;
}

export interface BrandOption {
  id: string;
  name: string;
  categoryId: string | null;
}

function byDisplayName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name, undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

interface ProductCategoryBrandFieldsProps {
  categoryId: string;
  brandId: string;
  categories: CategoryOption[];
  brands: BrandOption[];
  onCategoryChange: (
    categoryId: string,
    options?: { created?: boolean }
  ) => void;
  onBrandChange: (brandId: string) => void;
  onCategoriesUpdate: (categories: CategoryOption[]) => void;
  onBrandsUpdate: (brands: BrandOption[]) => void;
  /** Atomically add + select (preferred for product forms). */
  onCategoryCreated?: (category: CategoryOption) => void;
  onBrandCreated?: (brand: BrandOption) => void;
}

export function ProductCategoryBrandFields({
  categoryId,
  brandId,
  categories,
  brands,
  onCategoryChange,
  onBrandChange,
  onCategoriesUpdate,
  onBrandsUpdate,
  onCategoryCreated,
  onBrandCreated,
}: ProductCategoryBrandFieldsProps) {
  const { data: session } = useSession();
  const canCreateCategory =
    !!session?.user?.permissions &&
    hasPermission(session.user.permissions, Permission.CREATE_CATEGORIES);
  const canCreateBrand =
    !!session?.user?.permissions &&
    hasPermission(session.user.permissions, Permission.CREATE_BRANDS);

  const [categoryAddOpen, setCategoryAddOpen] = useState(false);
  const [brandAddOpen, setBrandAddOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newBrandName, setNewBrandName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [creatingBrand, setCreatingBrand] = useState(false);
  const [categoryDialogError, setCategoryDialogError] = useState<string | null>(
    null
  );
  const [brandDialogError, setBrandDialogError] = useState<string | null>(null);

  const sortedCategories = [...categories].sort(byDisplayName);
  const sortedBrands = [...brands].sort(byDisplayName);

  const handleCreateCategory = async () => {
    const name = newCategoryName.trim();
    if (!name || creatingCategory) return;

    setCreatingCategory(true);
    setCategoryDialogError(null);
    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      if (!response.ok) {
        const message = await readApiError(
          response,
          "Failed to create category"
        );
        setCategoryDialogError(message);
        toast.error(message);
        return;
      }

      const category: CategoryOption = await response.json();
      if (onCategoryCreated) {
        onCategoryCreated(category);
      } else {
        onCategoriesUpdate(
          [...categories, category].sort(byDisplayName)
        );
        onCategoryChange(category.id, { created: true });
      }
      setCategoryAddOpen(false);
      setNewCategoryName("");
      toast.success(`Category "${category.name}" created`);
    } catch {
      const message = "Could not create category. Check your connection and try again.";
      setCategoryDialogError(message);
      toast.error(message);
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleCreateBrand = async () => {
    const name = newBrandName.trim();
    if (!name || creatingBrand) return;

    setCreatingBrand(true);
    setBrandDialogError(null);
    try {
      const response = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      if (!response.ok) {
        const message = await readApiError(response, "Failed to create brand");
        setBrandDialogError(message);
        toast.error(message);
        return;
      }

      const brand: BrandOption = await response.json();
      if (onBrandCreated) {
        onBrandCreated(brand);
      } else {
        onBrandsUpdate(
          [...brands, brand].sort(byDisplayName)
        );
        onBrandChange(brand.id);
      }
      setBrandAddOpen(false);
      setNewBrandName("");
      toast.success(`Brand "${brand.name}" created`);
    } catch {
      const message = "Could not create brand. Check your connection and try again.";
      setBrandDialogError(message);
      toast.error(message);
    } finally {
      setCreatingBrand(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="categoryId">Category *</Label>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <Select
                key={`category-select-${categories.length}-${categoryId}`}
                value={categoryId || undefined}
                onValueChange={(value) => onCategoryChange(value)}
              >
                <SelectTrigger id="categoryId">
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {sortedCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {canCreateCategory && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                title="Add category"
                aria-label="Add category"
                onClick={() => {
                  setCategoryDialogError(null);
                  setCategoryAddOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="brandId">Brand</Label>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <Select
                key={`brand-select-${brands.length}-${brandId}`}
                value={brandId || "none"}
                onValueChange={(value) =>
                  onBrandChange(value === "none" ? "" : value)
                }
              >
                <SelectTrigger id="brandId">
                  <SelectValue placeholder="No brand (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No brand</SelectItem>
                  {sortedBrands.length === 0 ? (
                    <SelectItem value="empty-list" disabled>
                      No brands yet — add one with +
                    </SelectItem>
                  ) : (
                    sortedBrands.map((brand) => (
                      <SelectItem key={brand.id} value={brand.id}>
                        {brand.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            {canCreateBrand && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                title="Add global brand"
                aria-label="Add global brand"
                onClick={() => {
                  setBrandDialogError(null);
                  setBrandAddOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
              </Button>
            )}
          </div>
          
        </div>
      </div>

      <Dialog open={categoryAddOpen} onOpenChange={setCategoryAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Category</DialogTitle>
            <DialogDescription>
              Create a new category without leaving this form.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {categoryDialogError ? (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {categoryDialogError}
              </p>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="newCategoryName">Category name *</Label>
              <Input
                id="newCategoryName"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  e.stopPropagation();
                  void handleCreateCategory();
                }}
                placeholder="e.g., Electronics"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCategoryAddOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={creatingCategory || !newCategoryName.trim()}
                onClick={() => void handleCreateCategory()}
              >
                {creatingCategory ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating…
                  </>
                ) : (
                  "Create"
                )}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={brandAddOpen} onOpenChange={setBrandAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Brand</DialogTitle>
            <DialogDescription>
              Create a global brand available across all product categories.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {brandDialogError ? (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {brandDialogError}
              </p>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="newBrandName">Brand name *</Label>
              <Input
                id="newBrandName"
                value={newBrandName}
                onChange={(e) => setNewBrandName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  e.stopPropagation();
                  void handleCreateBrand();
                }}
                placeholder="e.g., Apple"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBrandAddOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={creatingBrand || !newBrandName.trim()}
                onClick={() => void handleCreateBrand()}
              >
                {creatingBrand ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating…
                  </>
                ) : (
                  "Create"
                )}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
