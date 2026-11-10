"use client";

import { useState, useEffect } from "react";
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
import { useRouter } from "next/navigation";
import { ScanBarcode, Wand2 } from "lucide-react";
import {
  derivePrimaryPriceFromVariations,
} from "@/lib/product-variations";
import { ProductCategoryBrandFields } from "./ProductCategoryBrandFields";
import { ProductImagePicker } from "./ProductImagePicker";
import { BarcodeScannerDialog } from "@/components/barcode/BarcodeScannerDialog";
import { readApiError } from "@/lib/api-errors";
import { toast } from "sonner";

interface Category {
  id: string;
  name: string;
}

interface Brand {
  id: string;
  name: string;
  categoryId: string | null;
}

interface AddItemModalProps {
  children: React.ReactNode;
  onSuccess?: () => void;
  canEditProductCost: boolean;
}

export function AddItemModal({
  children,
  onSuccess,
  canEditProductCost,
}: AddItemModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    sku: "",
    categoryId: "",
    brandId: "",
    stock: "",
    minStock: "",
    imageUrl: "",
  });
  const [variations, setVariations] = useState([
    { name: "item", quantityInBaseUnit: "1", price: "", cost: "" },
  ]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [skuManuallyEdited, setSkuManuallyEdited] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [skuWarning, setSkuWarning] = useState<string | null>(null);

  // Auto-generate SKU from product name
  const generateSKU = (name: string) => {
    if (!name) return "";
    // Remove special characters, convert to uppercase, replace spaces with hyphens
    return name
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, "")
      .replace(/\s+/g, "-")
      .substring(0, 20);
  };

  const applyGeneratedSku = () => {
    const fromName = generateSKU(formData.name);
    const sku =
      fromName ||
      `PRD-${Date.now().toString(36).toUpperCase().slice(-8)}`;
    setFormData((prev) => ({ ...prev, sku }));
    setSkuManuallyEdited(true);
    setSkuWarning(null);
    toast.success("SKU generated");
  };

  const checkSkuDuplicate = async (sku: string) => {
    const code = sku.trim();
    if (!code) {
      setSkuWarning(null);
      return;
    }
    try {
      const params = new URLSearchParams({ q: code, limit: "10" });
      const response = await fetch(`/api/inventory/search?${params}`);
      if (!response.ok) return;
      const data = await response.json();
      const products = (data.products || []) as Array<{
        name: string;
        sku: string;
      }>;
      const exact = products.find(
        (p) => p.sku.toLowerCase() === code.toLowerCase()
      );
      if (exact) {
        setSkuWarning(
          `A product already uses this SKU: ${exact.name}. Choose a different code.`
        );
      } else {
        setSkuWarning(null);
      }
    } catch {
      /* ignore lookup failures while typing */
    }
  };

  const applyScannedSku = (code: string) => {
    const sku = code.trim();
    if (!sku) return;
    setFormData((prev) => ({ ...prev, sku }));
    setSkuManuallyEdited(true);
    toast.success("Barcode saved as SKU");
    void checkSkuDuplicate(sku);
  };

  // Update SKU when name changes (if not manually edited)
  useEffect(() => {
    if (!skuManuallyEdited && formData.name) {
      setFormData((prev) => ({
        ...prev,
        sku: generateSKU(formData.name),
      }));
    }
  }, [formData.name, skuManuallyEdited]);

  // Fetch categories when modal opens
  useEffect(() => {
    if (open) {
      setFormError(null);
      fetchCategories();
      fetchBrands();
    }
  }, [open]);

  useEffect(() => {
    if (!open || !formData.categoryId) return;
    fetchBrands(formData.categoryId);
  }, [open, formData.categoryId]);

  const fetchCategories = async () => {
    try {
      const response = await fetch("/api/categories?limit=1000");
      if (!response.ok) {
        toast.error(await readApiError(response, "Failed to load categories"));
        return;
      }
      const data = await response.json();
      setCategories(
        [...(data.categories || [])].sort((a: Category, b: Category) =>
          a.name.localeCompare(b.name, undefined, {
            sensitivity: "base",
            numeric: true,
          })
        )
      );
    } catch {
      toast.error("Could not load categories. Check your connection.");
    }
  };

  const fetchBrands = async (categoryId?: string) => {
    try {
      const params = new URLSearchParams({ limit: "5000" });
      if (categoryId) {
        params.set("forCategoryId", categoryId);
      } else {
        params.set("categoryId", "standalone");
      }
      const response = await fetch(`/api/brands?${params.toString()}`);
      if (!response.ok) {
        toast.error(await readApiError(response, "Failed to load brands"));
        setBrands([]);
        return;
      }
      const data = await response.json();
      const fromApi: Brand[] = data.brands || [];
      setBrands((prev) => {
        const merged = new Map<string, Brand>();
        for (const brand of fromApi) merged.set(brand.id, brand);
        for (const brand of prev) merged.set(brand.id, brand);
        return Array.from(merged.values()).sort((a, b) =>
          a.name.localeCompare(b.name)
        );
      });
    } catch {
      toast.error("Could not load brands. Check your connection.");
      setBrands([]);
    }
  };

  const handleImageSelect = (file: File) => {
    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleImageRemove = () => {
    setImageFile(null);
    setImagePreview(null);
    setFormData((prev) => ({ ...prev, imageUrl: "" }));
  };

  const uploadImage = async (): Promise<string | null> => {
    if (!imageFile) return null;

    try {
      setUploading(true);
      const uploadFormData = new FormData();
      uploadFormData.append("file", imageFile);

      const response = await fetch("/api/upload", {
        method: "POST",
        body: uploadFormData,
      });

      if (response.ok) {
        const data = await response.json();
        return data.url;
      }

      throw new Error(
        await readApiError(response, "Failed to upload product image")
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to upload product image";
      setFormError(message);
      toast.error(message);
      return null;
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFormError(null);

    try {
      if (!formData.name.trim()) {
        setFormError("Product name is required.");
        setLoading(false);
        return;
      }
      if (!formData.sku.trim()) {
        setFormError("SKU is required.");
        setLoading(false);
        return;
      }
      if (!formData.categoryId) {
        setFormError("Please select a category.");
        setLoading(false);
        return;
      }

      // Upload image first if provided
      let imageUrl = formData.imageUrl;
      if (imageFile) {
        const uploadedUrl = await uploadImage();
        if (uploadedUrl) {
          imageUrl = uploadedUrl;
        } else {
          setLoading(false);
          return;
        }
      }

      const payload: any = {
        name: formData.name,
        description: formData.description,
        sku: formData.sku,
        categoryId: formData.categoryId,
        stock: formData.stock,
        minStock: formData.minStock,
      };
      const normalizedVariations = variations
        .map((variation) => {
          const costStr = String(variation.cost ?? "").trim();
          let cost: number | null = null;
          if (canEditProductCost && costStr !== "") {
            const c = Number(costStr);
            if (!Number.isNaN(c) && c >= 0) cost = c;
          }
          return {
            name: variation.name.trim(),
            quantityInBaseUnit: Number(variation.quantityInBaseUnit),
            price: Number(variation.price),
            cost,
          };
        })
        .filter((variation) => variation.name && variation.quantityInBaseUnit > 0 && variation.price >= 0);

      if (!normalizedVariations.length) {
        setFormError(
          "Add at least one variation with a name, base units (≥ 1), and price (≥ 0)."
        );
        setLoading(false);
        return;
      }

      const stock = formData.stock.trim();
      const minStock = formData.minStock.trim();
      if (stock && (Number.isNaN(Number(stock)) || Number(stock) < 0)) {
        setFormError("Stock must be zero or a positive number.");
        setLoading(false);
        return;
      }
      if (minStock && (Number.isNaN(Number(minStock)) || Number(minStock) < 0)) {
        setFormError("Minimum stock must be zero or a positive number.");
        setLoading(false);
        return;
      }
      payload.variations = normalizedVariations;
      payload.price = derivePrimaryPriceFromVariations(normalizedVariations);

      // Add optional fields only if they have values
      if (formData.brandId) {
        payload.brandId = formData.brandId;
      }
      if (imageUrl) {
        payload.imageUrl = imageUrl;
      }

      const response = await fetch("/api/inventory", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        toast.success("Product created successfully");
        setOpen(false);
        setFormData({
          name: "",
          description: "",
          sku: "",
          categoryId: "",
          brandId: "",
          stock: "",
          minStock: "",
          imageUrl: "",
        });
        setVariations([{ name: "item", quantityInBaseUnit: "1", price: "", cost: "" }]);
        setImageFile(null);
        setImagePreview(null);
        setSkuManuallyEdited(false);
        if (onSuccess) {
          onSuccess();
        }
        // Also trigger table refresh if available
        if ((window as any).refreshInventoryTable) {
          (window as any).refreshInventoryTable();
        }
        router.refresh();
      } else {
        const message = await readApiError(
          response,
          "Failed to create product. Please review the form and try again."
        );
        setFormError(message);
        toast.error(message);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to create product. Please try again.";
      setFormError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (!isOpen) {
      // Reset form when modal closes
      setFormData({
        name: "",
        description: "",
        sku: "",
        categoryId: "",
        brandId: "",
        stock: "",
        minStock: "",
        imageUrl: "",
      });
      setBrands([]);
      setVariations([{ name: "item", quantityInBaseUnit: "1", price: "", cost: "" }]);
      setSkuManuallyEdited(false);
      setFormError(null);
      setSkuWarning(null);
      setScannerOpen(false);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add New Product</DialogTitle>
          <DialogDescription>
            Add a new product to your inventory
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {formError}
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Product Name *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                required
                placeholder="e.g., iPhone 15 Pro"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="sku">SKU *</Label>
                <span className="text-[0.65rem] text-muted-foreground">
                  Barcode or internal code
                </span>
              </div>
              <div className="flex gap-2">
                <Input
                  id="sku"
                  value={formData.sku}
                  onChange={(e) => {
                    setFormData({ ...formData, sku: e.target.value });
                    setSkuManuallyEdited(true);
                    setSkuWarning(null);
                  }}
                  onBlur={() => void checkSkuDuplicate(formData.sku)}
                  required
                  placeholder="Scan barcode or generate"
                  className="min-w-0 flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  onClick={() => setScannerOpen(true)}
                  aria-label="Scan barcode into SKU"
                  title="Scan barcode"
                >
                  <ScanBarcode className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  onClick={applyGeneratedSku}
                  aria-label="Generate SKU"
                  title="Generate SKU"
                >
                  <Wand2 className="h-4 w-4" />
                </Button>
              </div>
              {skuWarning ? (
                <p className="text-xs text-amber-700 dark:text-amber-400" role="status">
                  {skuWarning}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Scan a package barcode into SKU, or generate one when there is no barcode. Name is still typed.
                </p>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Input
              id="description"
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              placeholder="Product description"
            />
          </div>
          <ProductCategoryBrandFields
            categoryId={formData.categoryId}
            brandId={formData.brandId}
            categories={categories}
            brands={brands}
            onCategoryChange={(value, options) => {
              setFormData((prev) => ({
                ...prev,
                categoryId: value,
                brandId: options?.created ? prev.brandId : "",
              }));
            }}
            onBrandChange={(value) =>
              setFormData((prev) => ({ ...prev, brandId: value }))
            }
            onCategoriesUpdate={setCategories}
            onBrandsUpdate={setBrands}
            onCategoryCreated={(category) => {
              setCategories((prev) =>
                [...prev, category].sort((a, b) =>
                  a.name.localeCompare(b.name, undefined, {
                    sensitivity: "base",
                    numeric: true,
                  })
                )
              );
              setFormData((prev) => ({ ...prev, categoryId: category.id }));
            }}
            onBrandCreated={(brand) => {
              setBrands((prev) =>
                [...prev, brand].sort((a, b) =>
                  a.name.localeCompare(b.name, undefined, {
                    sensitivity: "base",
                    numeric: true,
                  })
                )
              );
              setFormData((prev) => ({ ...prev, brandId: brand.id }));
            }}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="stock">Stock</Label>
              <Input
                id="stock"
                type="number"
                value={formData.stock}
                onChange={(e) =>
                  setFormData({ ...formData, stock: e.target.value })
                }
                placeholder="0"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="minStock">Min Stock</Label>
              <Input
                id="minStock"
                type="number"
                value={formData.minStock}
                onChange={(e) =>
                  setFormData({ ...formData, minStock: e.target.value })
                }
                placeholder="0"
              />
            </div>
          </div>
          <div className="space-y-3 rounded-md border p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Label>
                {canEditProductCost
                  ? "Variations (price & cost per sale unit)"
                  : "Variations (price per sale unit)"}
              </Label>
            
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setVariations((prev) => [
                    ...prev,
                    { name: "", quantityInBaseUnit: "1", price: "", cost: "" },
                  ])
                }
              >
                Add Variation
              </Button>
            </div>
            {variations.map((variation, index) => (
              <div
                key={index}
                className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end"
              >
                <Input
                  className="sm:col-span-3"
                  placeholder="Name (e.g. carton)"
                  value={variation.name}
                  onChange={(e) =>
                    setVariations((prev) =>
                      prev.map((v, i) => (i === index ? { ...v, name: e.target.value } : v))
                    )
                  }
                />
                <Input
                  className="sm:col-span-2"
                  type="number"
                  min="1"
                  placeholder="Base units"
                  value={variation.quantityInBaseUnit}
                  onChange={(e) =>
                    setVariations((prev) =>
                      prev.map((v, i) => (i === index ? { ...v, quantityInBaseUnit: e.target.value } : v))
                    )
                  }
                />
                <Input
                  className="sm:col-span-2"
                  type="number"
                  step="0.01"
                  placeholder="Price"
                  value={variation.price}
                  onChange={(e) =>
                    setVariations((prev) =>
                      prev.map((v, i) => (i === index ? { ...v, price: e.target.value } : v))
                    )
                  }
                />
                {canEditProductCost && (
                <Input
                  className="sm:col-span-2"
                  type="number"
                  step="0.01"
                  placeholder="Cost"
                  value={variation.cost}
                  onChange={(e) =>
                    setVariations((prev) =>
                      prev.map((v, i) => (i === index ? { ...v, cost: e.target.value } : v))
                    )
                  }
                />
                )}
                <div className="flex gap-2 sm:col-span-3">
                  {variations.length > 1 && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setVariations((prev) => prev.filter((_, i) => i !== index))}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <ProductImagePicker
            id="add-product-image"
            preview={imagePreview}
            onFileSelect={handleImageSelect}
            onRemove={handleImageRemove}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false);
                setSkuManuallyEdited(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading || uploading}>
              {loading || uploading
                ? uploading
                  ? "Uploading..."
                  : "Creating..."
                : "Create Product"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <BarcodeScannerDialog
      open={scannerOpen}
      onOpenChange={setScannerOpen}
      onScan={applyScannedSku}
      title="Scan product barcode"
      description="The scanned code is saved as the product SKU. Type the product name separately."
    />
    </>
  );
}
