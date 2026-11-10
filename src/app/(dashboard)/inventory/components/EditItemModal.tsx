"use client";



import { useState, useEffect, useRef, useCallback } from "react";

import {

  Dialog,

  DialogContent,

  DialogDescription,

  DialogFooter,

  DialogHeader,

  DialogTitle,

} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Label } from "@/components/ui/label";

import { Loader2, ScanBarcode } from "lucide-react";
import { toast } from "sonner";
import { ProductCategoryBrandFields } from "./ProductCategoryBrandFields";
import { ProductImagePicker } from "./ProductImagePicker";
import { BarcodeScannerDialog } from "@/components/barcode/BarcodeScannerDialog";

import {

  derivePrimaryPriceFromVariations,

} from "@/lib/product-variations";



interface Category {

  id: string;

  name: string;

}



interface Brand {

  id: string;

  name: string;

  categoryId: string | null;

}



interface Product {

  id: string;

  name: string;

  description: string | null;

  sku: string;

  category: string;

  categoryId?: string | null;

  price: number;

  cost: number | null;

  baseUnit?: string;

  variations?: Array<{

    name: string;

    quantityInBaseUnit: number;

    price: number;

    cost?: number | null;

  }>;

  stock: number;

  minStock: number;

  unit: string;

  imageUrl: string | null;

  brand: {

    id: string;

    name: string;

  } | null;

}



interface EditItemModalProps {

  product: Product | null;

  open: boolean;

  onOpenChange: (open: boolean) => void;

  onSuccess?: () => void;

  canViewProductCost: boolean;

  canEditProductCost: boolean;

}



const emptyForm = {

  name: "",

  description: "",

  sku: "",

  categoryId: "",

  brandId: "",

  stock: "",

  minStock: "",

  imageUrl: "",

};



export function EditItemModal({

  product,

  open,

  onOpenChange,

  onSuccess,

  canViewProductCost,

  canEditProductCost,

}: EditItemModalProps) {

  const [loading, setLoading] = useState(false);

  const [initializing, setInitializing] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);

  const [brands, setBrands] = useState<Brand[]>([]);

  const [formData, setFormData] = useState(emptyForm);

  const [variations, setVariations] = useState([

    { name: "item", quantityInBaseUnit: "1", price: "", cost: "" },

  ]);

  const [imageFile, setImageFile] = useState<File | null>(null);

  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [imageRemoved, setImageRemoved] = useState(false);

  const [skuManuallyEdited, setSkuManuallyEdited] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);



  const originalBrandIdRef = useRef("");

  const userChangedCategoryRef = useRef(false);



  const resetFormState = useCallback(() => {

    setFormData(emptyForm);

    setVariations([{ name: "item", quantityInBaseUnit: "1", price: "", cost: "" }]);

    setImageFile(null);

    setImagePreview(null);

    setImageRemoved(false);

    setSkuManuallyEdited(false);

    setBrands([]);

    setCategories([]);

    setLoadError(null);

    originalBrandIdRef.current = "";

    userChangedCategoryRef.current = false;

  }, []);



  const fetchBrandsForCategory = useCallback(

    async (categoryId: string, selectedBrand?: { id: string; name: string } | null) => {

      try {

        const response = await fetch(

          `/api/brands?limit=5000&forCategoryId=${encodeURIComponent(categoryId)}`

        );

        const data = await response.json();

        let list: Brand[] = data.brands || [];



        if (

          selectedBrand?.id &&

          !list.some((brand) => brand.id === selectedBrand.id)

        ) {

          list = [

            {

              id: selectedBrand.id,

              name: selectedBrand.name,

              categoryId: null,

            },

            ...list,

          ];

        }



        setBrands((prev) => {
          const merged = new Map<string, Brand>();
          for (const brand of list) merged.set(brand.id, brand);
          for (const brand of prev) merged.set(brand.id, brand);
          return Array.from(merged.values()).sort((a, b) =>
            a.name.localeCompare(b.name)
          );
        });

        return list;

      } catch (error) {

        console.error("Error fetching brands:", error);

        setBrands([]);

        return [];

      }

    },

    []

  );



  const initializeForm = useCallback(

    async (productId: string) => {

      setInitializing(true);

      setLoadError(null);



      try {

        const [productRes, categoriesRes] = await Promise.all([

          fetch(`/api/inventory/${productId}`),

          fetch("/api/categories?limit=1000"),

        ]);



        if (!productRes.ok) {

          throw new Error("Failed to load product details");

        }



        const fullProduct: Product = await productRes.json();

        const categoriesData = await categoriesRes.json();

        const categoryList: Category[] = categoriesData.categories || [];



        const category = categoryList.find(

          (item) =>

            item.name.toLowerCase() === fullProduct.category?.toLowerCase()

        );

        const categoryId = fullProduct.categoryId || category?.id || "";

        const brandId = fullProduct.brand?.id || "";



        originalBrandIdRef.current = brandId;

        userChangedCategoryRef.current = false;



        let brandList: Brand[] = [];

        if (categoryId) {

          brandList = await fetchBrandsForCategory(categoryId, fullProduct.brand);

        }



        setCategories(
          [...categoryList].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, {
              sensitivity: "base",
              numeric: true,
            })
          )
        );

        setFormData({

          name: fullProduct.name,

          description: fullProduct.description || "",

          sku: fullProduct.sku,

          categoryId,

          brandId,

          stock: fullProduct.stock === 0 ? "" : String(fullProduct.stock),

          minStock:

            fullProduct.minStock === 0 ? "" : String(fullProduct.minStock),

          imageUrl: fullProduct.imageUrl || "",

        });



        if (

          Array.isArray(fullProduct.variations) &&

          fullProduct.variations.length > 0

        ) {

          setVariations(

            fullProduct.variations.map((variation) => ({

              name: variation.name,

              quantityInBaseUnit: String(variation.quantityInBaseUnit),

              price: String(variation.price),

              cost:

                variation.cost != null && variation.cost !== undefined

                  ? String(variation.cost)

                  : "",

            }))

          );

        } else {

          setVariations([

            { name: "item", quantityInBaseUnit: "1", price: "", cost: "" },

          ]);

        }



        setImagePreview(fullProduct.imageUrl || null);

        setImageFile(null);

        setImageRemoved(false);

        setSkuManuallyEdited(true);

      } catch (error) {

        console.error("Error initializing edit form:", error);

        setLoadError("Could not load product details. Please try again.");

      } finally {

        setInitializing(false);

      }

    },

    [fetchBrandsForCategory]

  );



  useEffect(() => {

    if (!open) {

      resetFormState();

      return;

    }



    if (product?.id) {

      void initializeForm(product.id);

    }

  }, [open, product?.id, initializeForm, resetFormState]);



  useEffect(() => {

    if (!open || initializing || !userChangedCategoryRef.current) return;

    if (!formData.categoryId) {

      setBrands([]);

      return;

    }



    void fetchBrandsForCategory(formData.categoryId);

  }, [open, formData.categoryId, initializing, fetchBrandsForCategory]);



  const handleCategoryChange = (
    value: string,
    options?: { created?: boolean }
  ) => {
    if (!options?.created) {
      userChangedCategoryRef.current = true;
    }

    setFormData((prev) => ({
      ...prev,
      categoryId: value,
      brandId: options?.created ? prev.brandId : "",
    }));
  };



  const handleImageSelect = (file: File) => {
    setImageFile(file);
    setImageRemoved(false);
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleImageRemove = () => {
    setImageFile(null);
    setImagePreview(null);
    setImageRemoved(true);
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



      throw new Error("Failed to upload image");

    } catch (error) {

      console.error("Error uploading image:", error);

      alert("Failed to upload image");

      return null;

    } finally {

      setUploading(false);

    }

  };



  const handleSubmit = async (e: React.FormEvent) => {

    e.preventDefault();

    if (!product) return;



    setLoading(true);



    try {

      if (!formData.categoryId) {

        alert("Please select a category.");

        setLoading(false);

        return;

      }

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



      const payload: Record<string, unknown> = {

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

          const base = {

            name: variation.name.trim(),

            quantityInBaseUnit: Number(variation.quantityInBaseUnit),

            price: Number(variation.price),

          };

          return canEditProductCost ? { ...base, cost } : base;

        })

        .filter(

          (variation) =>

            variation.name &&

            variation.quantityInBaseUnit > 0 &&

            variation.price >= 0

        );



      if (!normalizedVariations.length) {

        alert(

          "Please add at least one valid variation with name, conversion, and price."

        );

        setLoading(false);

        return;

      }



      payload.variations = normalizedVariations;

      payload.price = derivePrimaryPriceFromVariations(normalizedVariations);



      let brandId = formData.brandId || null;

      if (

        !brandId &&

        !userChangedCategoryRef.current &&

        originalBrandIdRef.current

      ) {

        brandId = originalBrandIdRef.current;

      }

      payload.brandId = brandId;



      if (imageFile) {
        payload.imageUrl = imageUrl;
      } else if (imageRemoved) {
        payload.imageUrl = null;
      } else if (imageUrl) {
        payload.imageUrl = imageUrl;
      }



      const response = await fetch(`/api/inventory/${product.id}`, {

        method: "PUT",

        headers: {

          "Content-Type": "application/json",

        },

        body: JSON.stringify(payload),

      });



      if (response.ok) {

        onOpenChange(false);

        onSuccess?.();

        if ((window as Window & { refreshInventoryTable?: () => void }).refreshInventoryTable) {

          (window as Window & { refreshInventoryTable?: () => void }).refreshInventoryTable?.();

        }

      } else {

        const error = await response.json();

        alert(error.error || "Failed to update product");

      }

    } catch (error) {

      console.error("Error updating product:", error);

      alert("Failed to update product");

    } finally {

      setLoading(false);

    }

  };



  if (!product) return null;

  const applyScannedSku = (code: string) => {
    const sku = code.trim();
    if (!sku) return;
    setFormData((prev) => ({ ...prev, sku }));
    setSkuManuallyEdited(true);
    toast.success("Barcode saved as SKU");
  };

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>

      <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto">

        <DialogHeader>

          <DialogTitle>Edit Product</DialogTitle>

          <DialogDescription>Update product information</DialogDescription>

        </DialogHeader>



        {initializing ? (

          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">

            <Loader2 className="h-5 w-5 animate-spin" />

            Loading product details…

          </div>

        ) : loadError ? (

          <div className="space-y-4 py-6 text-center">

            <p className="text-sm text-destructive">{loadError}</p>

            <Button

              type="button"

              variant="outline"

              onClick={() => product?.id && void initializeForm(product.id)}

            >

              Retry

            </Button>

          </div>

        ) : (

          <form onSubmit={handleSubmit} className="space-y-4">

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

                />

              </div>

              <div className="space-y-2">

                <Label htmlFor="sku">SKU *</Label>

                <div className="flex gap-2">

                  <Input

                    id="sku"

                    value={formData.sku}

                    onChange={(e) => {

                      setFormData({ ...formData, sku: e.target.value });

                      setSkuManuallyEdited(true);

                    }}

                    required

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

                </div>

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

              />

            </div>

            <ProductCategoryBrandFields
              categoryId={formData.categoryId}
              brandId={formData.brandId}
              categories={categories}
              brands={brands}
              onCategoryChange={handleCategoryChange}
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

                  {canViewProductCost

                    ? "Variations (price & cost per sale unit)"

                    : "Variations (price per sale unit)"}

                </Label>

                <Button

                  type="button"

                  variant="outline"

                  size="sm"

                  className="w-full sm:w-auto"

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

                    placeholder="Variation name"

                    value={variation.name}

                    onChange={(e) =>

                      setVariations((prev) =>

                        prev.map((v, i) =>

                          i === index ? { ...v, name: e.target.value } : v

                        )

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

                        prev.map((v, i) =>

                          i === index

                            ? { ...v, quantityInBaseUnit: e.target.value }

                            : v

                        )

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

                        prev.map((v, i) =>

                          i === index ? { ...v, price: e.target.value } : v

                        )

                      )

                    }

                  />

                  {canViewProductCost && (

                    <Input

                      className="sm:col-span-2"

                      type="number"

                      step="0.01"

                      placeholder="Cost"

                      value={variation.cost}

                      onChange={(e) =>

                        setVariations((prev) =>

                          prev.map((v, i) =>

                            i === index ? { ...v, cost: e.target.value } : v

                          )

                        )

                      }

                      disabled={!canEditProductCost}

                    />

                  )}

                  <div className="flex gap-2 sm:col-span-3">

                    {variations.length > 1 && (

                      <Button

                        type="button"

                        variant="destructive"

                        size="sm"

                        className="w-full sm:w-auto"

                        onClick={() =>

                          setVariations((prev) =>

                            prev.filter((_, i) => i !== index)

                          )

                        }

                      >

                        Remove

                      </Button>

                    )}

                  </div>

                </div>

              ))}

            </div>

            <ProductImagePicker
              id="edit-product-image"
              preview={imagePreview}
              onFileSelect={handleImageSelect}
              onRemove={handleImageRemove}
            />

            <DialogFooter>

              <Button

                type="button"

                variant="outline"

                className="w-full sm:w-auto"

                onClick={() => onOpenChange(false)}

              >

                Cancel

              </Button>

              <Button

                type="submit"

                className="w-full sm:w-auto"

                disabled={loading || uploading}

              >

                {loading || uploading

                  ? uploading

                    ? "Uploading..."

                    : "Updating..."

                  : "Update Product"}

              </Button>

            </DialogFooter>

          </form>

        )}

      </DialogContent>

    </Dialog>
    <BarcodeScannerDialog
      open={scannerOpen}
      onOpenChange={setScannerOpen}
      onScan={applyScannedSku}
      title="Scan product barcode"
      description="The scanned code replaces the product SKU."
    />
    </>
  );

}


