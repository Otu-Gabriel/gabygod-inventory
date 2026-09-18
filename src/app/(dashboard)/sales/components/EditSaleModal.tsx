"use client";

import { useState, useEffect, useRef } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCurrency } from "@/hooks/useCurrency";
import {
  ProductSearchInput,
  type ProductSearchInputHandle,
} from "@/components/ProductSearchInput";
import { ClipboardList, Mail, Package, Phone, StickyNote, User, Wallet } from "lucide-react";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasAnyPermission } from "@/lib/permissions";
import { AddStockModal } from "@/app/(dashboard)/inventory/components/AddStockModal";
import {
  applySaleItemPatch,
  calculateSaleCatalogTotals,
  getItemBaseQuantity,
  getProductVariations,
  type SaleFormItem,
  type SaleFormProduct,
} from "@/lib/sale-form-calculations";
import { SaleItemPriceRow } from "./SaleItemPriceRow";
import { SalePaymentsEditor } from "./SalePaymentsEditor";
import { SaleFormSection } from "./SaleFormSection";
import { toast } from "sonner";
import {
  createSalePaymentDraft,
  getVisibleSalePayments,
  salePaymentsForSave,
  salePaymentsMatchDue,
  type SalePaymentDraft,
} from "@/lib/sale-payments";

const DEFAULT_CUSTOMER_DISPLAY_NAME = ".............";

interface Product extends SaleFormProduct {}

type SaleItem = SaleFormItem;

interface Sale {
  id: string;
  saleNumber: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  status: string;
  paymentMethod?: string;
  totalAmount?: number;
  notes?: string;
  payments?: Array<{ method: string; amount: number }>;
  items: Array<{
    productId?: string;
    product: {
      id?: string;
      name: string;
      price?: number;
      stock?: number;
      sku?: string;
      cost?: number | null;
    };
    quantity: number;
    saleUnit?: string;
    baseQuantity?: number;
    price: number;
    discount: number;
    subtotal: number;
  }>;
}

interface EditSaleModalProps {
  sale: Sale | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaleUpdated?: () => void;
}

export function EditSaleModal({
  sale,
  open,
  onOpenChange,
  onSaleUpdated,
}: EditSaleModalProps) {
  const { data: session } = useSession();
  const formatCurrency = useCurrency();
  const [restockProduct, setRestockProduct] = useState<{
    id: string;
    name: string;
    sku: string;
    stock: number;
    unit: string;
  } | null>(null);
  const [restockOpen, setRestockOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [status, setStatus] = useState("completed");
  const [payments, setPayments] = useState<SalePaymentDraft[]>(() => [
    createSalePaymentDraft("cash", 0),
  ]);
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<SaleItem[]>([]);
  const productSearchRefs = useRef<(ProductSearchInputHandle | null)[]>([]);
  const focusNewItemSearch = useRef(false);

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    if (sale) {
      setCustomerName(sale.customerName);
      setCustomerEmail(sale.customerEmail || "");
      setCustomerPhone(sale.customerPhone || "");
      setStatus(sale.status);
      const visiblePayments = getVisibleSalePayments({
        totalAmount: sale.totalAmount,
        paymentMethod: sale.paymentMethod,
        payments: sale.payments,
      });
      setPayments(
        visiblePayments.length
          ? visiblePayments.map((payment) =>
              createSalePaymentDraft(payment.method, payment.amount)
            )
          : [createSalePaymentDraft("cash", sale.totalAmount || 0)]
      );
      setNotes(sale.notes || "");
      const saleItems = sale.items.map((item) => {
        const quantity = item.quantity || 1;
        const lineDiscount = item.discount || 0;
        const catalogUnit = item.price || 0;
        const unitPrice =
          quantity > 0
            ? Math.max(0, catalogUnit - lineDiscount / quantity)
            : catalogUnit;
        const discount =
          quantity > 0 ? Math.max(0, lineDiscount / quantity) : 0;
        return {
          productId: item.productId || item.product?.id || "",
          quantity,
          discount,
          saleUnit: item.saleUnit || "item",
          unitPrice,
        };
      });
      setItems(saleItems);
      
      // Cache products from sale items
      const saleProducts = sale.items
        .map((item) => item.product)
        .filter((p) => p.id)
        .map((p) => ({
          id: p.id!,
          name: p.name,
          price: p.price || 0,
          stock: p.stock || 0,
          sku: p.sku,
          baseUnit: (p as any).baseUnit,
          variations: (p as any).variations,
        }));
      setProducts(saleProducts);
    }
  }, [sale]);

  const fetchCategories = async () => {
    try {
      const response = await fetch("/api/categories?limit=500");
      if (!response.ok) return;
      const data = await response.json();
      const names = (data.categories || [])
        .map((category: { name?: string }) => category.name)
        .filter(Boolean);
      setCategories(Array.from(new Set(names)) as string[]);
    } catch (error) {
      console.error("Error fetching categories:", error);
    }
  };

  const addItem = () => {
    focusNewItemSearch.current = true;
    setItems((prev) => [
      ...prev,
      { productId: "", quantity: 1, discount: 0, saleUnit: "item", unitPrice: 0 },
    ]);
  };

  useEffect(() => {
    if (!focusNewItemSearch.current) return;
    focusNewItemSearch.current = false;
    const index = items.length - 1;
    window.setTimeout(() => productSearchRefs.current[index]?.focus(), 50);
  }, [items.length]);

  const fetchProductDetails = async (productId: string): Promise<Product | null> => {
    try {
      const response = await fetch(`/api/inventory/${productId}`);
      if (!response.ok) return null;
      const product = await response.json();
      return {
        id: product.id,
        name: product.name,
        price: product.price,
        stock: product.stock,
        sku: product.sku,
        category: product.category,
        unit: product.unit,
        baseUnit: product.baseUnit,
        variations: product.variations,
      };
    } catch (error) {
      console.error("Error fetching product details:", error);
      return null;
    }
  };

  const cacheProductIfNeeded = async (productId: string) => {
    if (!productId) return;
    if (products.some((p) => p.id === productId)) return;
    const fetchedProduct = await fetchProductDetails(productId);
    if (fetchedProduct) {
      setProducts((prev) =>
        prev.some((p) => p.id === fetchedProduct.id) ? prev : [...prev, fetchedProduct],
      );
    }
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const patchItem = (
    index: number,
    patch: Partial<SaleItem>,
    productOverride?: Product
  ) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const productId = patch.productId || item.productId;
        const product =
          productOverride || products.find((p) => p.id === productId);
        return applySaleItemPatch(product, item, patch);
      })
    );
  };

  useEffect(() => {
    const missingIds = items
      .map((item) => item.productId)
      .filter((id): id is string => Boolean(id) && !products.some((p) => p.id === id));

    if (missingIds.length === 0) return;
    missingIds.forEach((id) => {
      cacheProductIfNeeded(id);
    });
  }, [items, products]);

  const { subtotal, totalDiscount, totalMarkup, total } = calculateSaleCatalogTotals(
    items,
    products
  );
  const canRestock = hasAnyPermission(session?.user?.permissions || [], [
    Permission.EDIT_INVENTORY,
    Permission.CREATE_INVENTORY,
  ]);

  const applyRestockedProduct = (updated: { id: string; stock: number }) => {
    setProducts((prev) =>
      prev.map((product) =>
        product.id === updated.id
          ? { ...product, stock: updated.stock }
          : product
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sale) return;

    const validItems = items.filter((item) => item.productId && item.quantity > 0);
    if (validItems.length === 0) {
      alert("Please add at least one product with a quantity greater than 0");
      return;
    }

    const unsellable = validItems.some((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return false;
      return getItemBaseQuantity(product, item) > product.stock;
    });
    if (unsellable && (status === "completed" || status === "installment")) {
      toast.error(
        "One or more products are out of stock or have insufficient quantity. This sale cannot be completed until stock is available."
      );
      return;
    }

    if (
      (status === "completed" || status === "installment") &&
      total > 0 &&
      !salePaymentsMatchDue(payments, total)
    ) {
      toast.error(
        "Payment amounts must add up to the sale total before you can save."
      );
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/sales/${sale.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customerName: customerName.trim() || DEFAULT_CUSTOMER_DISPLAY_NAME,
          customerEmail,
          customerPhone,
          status,
          payments: salePaymentsForSave(payments),
          notes,
          items: validItems,
          
        }),
      });

      if (response.ok) {
        onOpenChange(false);
        onSaleUpdated?.();
      } else {
        const error = await response.json();
        alert(error.error || "Failed to update sale");
      }
    } catch (error) {
      console.error("Error updating sale:", error);
      alert("Failed to update sale");
    } finally {
      setLoading(false);
    }
  };

  if (!sale) return null;

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Sale - {sale.saleNumber}</DialogTitle>
          <DialogDescription>
            Update sale information and items
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          <SaleFormSection icon={User} title="Customer Information">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="customerName">Customer Name</Label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="customerName"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="customerPhone">Phone</Label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="customerPhone"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="customerEmail">Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="customerEmail"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes (Optional)</Label>
              <div className="relative">
                <StickyNote className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add any additional notes about this sale..."
                  className="min-h-[88px] pl-9"
                />
              </div>
            </div>
          </SaleFormSection>

          <SaleFormSection icon={ClipboardList} title="Sale Details">
            <div className="space-y-2 sm:max-w-xs">
              <Label htmlFor="status">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  {status === "installment" && (
                    <SelectItem value="installment">Installment</SelectItem>
                  )}
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                  <SelectItem value="returned">Returned</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </SaleFormSection>

          <SaleFormSection
            icon={Package}
            title="Products"
            actions={
              <div className="flex items-center gap-2">
                {categories.length > 0 && (
                  <Select
                    value={selectedCategory}
                    onValueChange={setSelectedCategory}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="Filter by category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      {categories.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addItem}
                >
                  Add product
                </Button>
              </div>
            }
          >
            {items.map((item, index) => {
              const selectedProduct = products.find(
                (p) => p.id === item.productId
              );

              return (
                <div key={index} className="space-y-2 rounded-lg border bg-muted/30 p-4">
                  <div className="grid grid-cols-1 gap-4">
                    <ProductSearchInput
                      ref={(handle) => {
                        productSearchRefs.current[index] = handle;
                      }}
                      value={item.productId}
                      stock={selectedProduct?.stock}
                      onChange={(productId) => {
                        patchItem(index, { productId });
                        cacheProductIfNeeded(productId);
                      }}
                      onProductSelect={async (product) => {
                        setProducts((prev) => {
                          const existingIndex = prev.findIndex((p) => p.id === product.id);
                          if (existingIndex === -1) return [...prev, product];
                          const next = [...prev];
                          next[existingIndex] = { ...next[existingIndex], ...product };
                          return next;
                        });
                        await cacheProductIfNeeded(product.id);
                        const firstVariation =
                          getProductVariations(product).find((v) => v.quantityInBaseUnit === 1) ||
                          getProductVariations(product)[0];
                        patchItem(
                          index,
                          {
                            productId: product.id,
                            saleUnit: firstVariation?.name || "item",
                          },
                          product
                        );
                      }}
                      category={selectedCategory && selectedCategory !== "all" ? selectedCategory : undefined}
                      label="Product (scan barcode or search)"
                      placeholder="Scan barcode or type product name / SKU..."
                    />
                  </div>

                  <SaleItemPriceRow
                    item={item}
                    product={selectedProduct}
                    formatCurrency={formatCurrency}
                    canRemove={items.length > 1}
                    canRestock={canRestock}
                    onChange={(patch) => patchItem(index, patch, selectedProduct)}
                    onRemove={() => removeItem(index)}
                    onRestock={() => {
                      if (!selectedProduct) return;
                      setRestockProduct({
                        id: selectedProduct.id,
                        name: selectedProduct.name,
                        sku: selectedProduct.sku || "",
                        stock: selectedProduct.stock,
                        unit:
                          selectedProduct.baseUnit ||
                          selectedProduct.unit ||
                          "items",
                      });
                      setRestockOpen(true);
                    }}
                  />
                </div>
              );
            })}
          </SaleFormSection>
          <SaleFormSection icon={Wallet} title="Payment Information">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium tabular-nums">
                  {formatCurrency(subtotal)}
                </span>
              </div>
              {totalMarkup > 0 ? (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Markup</span>
                  <span className="font-medium tabular-nums text-green-600">
                    +{formatCurrency(totalMarkup)}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Discount</span>
                  <span
                    className={`font-medium tabular-nums ${
                      totalDiscount > 0 ? "text-red-600" : ""
                    }`}
                  >
                    -{formatCurrency(totalDiscount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t pt-2 text-base font-semibold sm:text-lg">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(total)}</span>
              </div>
            </div>
            <div className="border-t pt-4">
              <SalePaymentsEditor
                embedded
                amountDue={total}
                payments={payments}
                onChange={setPayments}
                formatCurrency={formatCurrency}
              />
            </div>
          </SaleFormSection>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                loading ||
                ((status === "completed" || status === "installment") &&
                  items.some((item) => {
                    if (!item.productId) return false;
                    const product = products.find((p) => p.id === item.productId);
                    if (!product) return false;
                    return getItemBaseQuantity(product, item) > product.stock;
                  })) ||
                ((status === "completed" || status === "installment") &&
                  total > 0 &&
                  !salePaymentsMatchDue(payments, total))
              }
            >
              {loading ? "Updating..." : "Update Sale"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <AddStockModal
      nested
      product={restockProduct}
      open={restockOpen}
      onOpenChange={(nextOpen) => {
        setRestockOpen(nextOpen);
        if (!nextOpen) setRestockProduct(null);
      }}
      onSuccess={applyRestockedProduct}
    />
    </>
  );
}
