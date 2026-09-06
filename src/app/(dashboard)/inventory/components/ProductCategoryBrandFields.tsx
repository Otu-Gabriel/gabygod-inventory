"use client";

import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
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

export interface CategoryOption {
  id: string;
  name: string;
}

export interface BrandOption {
  id: string;
  name: string;
  categoryId: string | null;
}

interface ProductCategoryBrandFieldsProps {
  categoryId: string;
  brandId: string;
  categories: CategoryOption[];
  brands: BrandOption[];
  onCategoryChange: (categoryId: string) => void;
  onBrandChange: (brandId: string) => void;
  onCategoriesUpdate: (categories: CategoryOption[]) => void;
  onBrandsUpdate: (brands: BrandOption[]) => void;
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

  const handleCreateCategory = async () => {
    const name = newCategoryName.trim();
    if (!name || creatingCategory) return;

    setCreatingCategory(true);
    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      if (!response.ok) {
        const error = await response.json();
        alert(error.error || "Failed to create category");
        return;
      }

      const category: CategoryOption = await response.json();
      onCategoriesUpdate([...categories, category]);
      onCategoryChange(category.id);
      setCategoryAddOpen(false);
      setNewCategoryName("");
    } catch (error) {
      console.error("Error creating category:", error);
      alert("Failed to create category");
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleCreateBrand = async () => {
    const name = newBrandName.trim();
    if (!name || !categoryId || creatingBrand) return;

    setCreatingBrand(true);
    try {
      const response = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, categoryId }),
      });

      if (!response.ok) {
        const error = await response.json();
        alert(error.error || "Failed to create brand");
        return;
      }

      const brand: BrandOption = await response.json();
      onBrandsUpdate([...brands, brand]);
      onBrandChange(brand.id);
      setBrandAddOpen(false);
      setNewBrandName("");
    } catch (error) {
      console.error("Error creating brand:", error);
      alert("Failed to create brand");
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
              <Select value={categoryId} onValueChange={onCategoryChange}>
                <SelectTrigger id="categoryId">
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((category) => (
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
                onClick={() => setCategoryAddOpen(true)}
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
                value={brandId || "none"}
                disabled={!categoryId}
                onValueChange={(value) =>
                  onBrandChange(value === "none" ? "" : value)
                }
              >
                <SelectTrigger id="brandId">
                  <SelectValue
                    placeholder={
                      categoryId ? "No brand" : "Select category first"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No brand</SelectItem>
                  {!categoryId ? (
                    <SelectItem value="pick-category" disabled>
                      Select a category first
                    </SelectItem>
                  ) : brands.length === 0 ? (
                    <SelectItem value="empty-list" disabled>
                      No brands for this category
                    </SelectItem>
                  ) : (
                    brands.map((brand) => (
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
                title="Add brand"
                aria-label="Add brand"
                disabled={!categoryId}
                onClick={() => setBrandAddOpen(true)}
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
              Create a brand linked to the selected category.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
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
                disabled={creatingBrand || !newBrandName.trim() || !categoryId}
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
