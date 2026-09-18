"use client";

import { useState, useEffect, useRef } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "next/navigation";
import { formatDate, cn, numericInputValue, parseIntInput } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { ChevronDown, Search, X } from "lucide-react";
import {
  ProductSearchInput,
  type ProductSearchInputHandle,
} from "@/components/ProductSearchInput";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasAnyPermission } from "@/lib/permissions";
import { AddStockModal } from "@/app/(dashboard)/inventory/components/AddStockModal";
import {
  INSTALLMENT_PRICING_OPTIONS,
  type InstallmentPricingAdjustmentType,
} from "@/lib/installment-pricing";
import {
  applySaleItemPatch,
  calculateSaleCatalogTotals,
  getItemBaseQuantity,
  getProductVariations,
  previewAverageInstallmentAmount,
  previewInstallmentPricing,
  previewInstallmentSchedule,
  type SaleFormItem,
  type SaleFormProduct,
} from "@/lib/sale-form-calculations";
import { SaleItemPriceRow } from "./SaleItemPriceRow";
import { SalePaymentsEditor } from "./SalePaymentsEditor";
import { toast } from "sonner";
import {
  createSalePaymentDraft,
  salePaymentsForSave,
  salePaymentsMatchDue,
  type SalePaymentDraft,
} from "@/lib/sale-payments";

const DEFAULT_CUSTOMER_DISPLAY_NAME = ".............";

interface Product extends SaleFormProduct {}

type SaleItem = SaleFormItem;

interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
}

interface AddSaleModalProps {
  children: React.ReactNode;
  onSaleCreated?: () => void;
}

export function AddSaleModal({ children, onSaleCreated }: AddSaleModalProps) {
  const { data: session } = useSession();
  const formatCurrency = useCurrency();
  const router = useRouter();
  const productSearchRefs = useRef<(ProductSearchInputHandle | null)[]>([]);
  const focusNewItemSearch = useRef(false);
  const [restockProduct, setRestockProduct] = useState<{
    id: string;
    name: string;
    sku: string;
    stock: number;
    unit: string;
  } | null>(null);
  const [restockOpen, setRestockOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null,
  );
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [customerSuggestions, setCustomerSuggestions] = useState<Customer[]>(
    [],
  );
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const customerInputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(false);
  const [payments, setPayments] = useState<SalePaymentDraft[]>(() => [
    createSalePaymentDraft("cash", 0),
  ]);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("completed");
  const [isInstallment, setIsInstallment] = useState(false);
  const [downPayment, setDownPayment] = useState(0);
  const [numberOfInstallments, setNumberOfInstallments] = useState(3);
  const [frequency, setFrequency] = useState("monthly");
  const [startDate, setStartDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [pricingAdjustment, setPricingAdjustment] =
    useState<InstallmentPricingAdjustmentType>("NONE");
  const [adjustmentInput, setAdjustmentInput] = useState("");
  const [items, setItems] = useState<SaleItem[]>([
    { productId: "", quantity: 1, discount: 0, saleUnit: "item", unitPrice: 0 },
  ]);

  useEffect(() => {
    fetchCategories();
  }, []);

  // Reset form when modal closes
  useEffect(() => {
    if (!open) {
      setItems([{ productId: "", quantity: 1, discount: 0, saleUnit: "item", unitPrice: 0 }]);
      setSelectedCategory("all");
      setCustomerName("");
      setCustomerEmail("");
      setCustomerPhone("");
      setSelectedCustomerId(null);
      setCustomerSearchQuery("");
      setCustomerSuggestions([]);
      setIsNewCustomer(true);
      setPayments([createSalePaymentDraft("cash", 0)]);
      setNotes("");
      setStatus("completed");
      setIsInstallment(false);
      setDownPayment(0);
      setNumberOfInstallments(3);
      setFrequency("monthly");
      setStartDate(new Date().toISOString().split("T")[0]);
      setPricingAdjustment("NONE");
      setAdjustmentInput("");
      setMoreDetailsOpen(false);
    }
  }, [open]);

  // Debounced customer search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (customerSearchQuery.length >= 2 && !selectedCustomerId) {
        searchCustomers(customerSearchQuery);
      } else {
        setCustomerSuggestions([]);
        setShowSuggestions(false);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [customerSearchQuery, selectedCustomerId]);

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node) &&
        customerInputRef.current &&
        !customerInputRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const searchCustomers = async (query: string) => {
    try {
      const response = await fetch(
        `/api/customers/search?q=${encodeURIComponent(query)}&limit=10`,
      );
      const data = await response.json();
      setCustomerSuggestions(data.customers || []);
      setShowSuggestions(true);
    } catch (error) {
      console.error("Error searching customers:", error);
      setCustomerSuggestions([]);
    }
  };

  const handleCustomerSelect = (customer: Customer) => {
    setSelectedCustomerId(customer.id);
    setCustomerName(customer.name);
    setCustomerEmail(customer.email || "");
    setCustomerPhone(customer.phone || "");
    setCustomerSearchQuery(customer.name);
    setCustomerSuggestions([]);
    setShowSuggestions(false);
    setIsNewCustomer(false);
  };

  const handleCustomerNameChange = (value: string) => {
    setCustomerName(value);
    setCustomerSearchQuery(value);
    setSelectedCustomerId(null);
    setIsNewCustomer(true);
    if (value.length < 2) {
      setCustomerSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const clearCustomerSelection = () => {
    setSelectedCustomerId(null);
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setCustomerSearchQuery("");
    setCustomerSuggestions([]);
    setShowSuggestions(false);
    setIsNewCustomer(true);
    customerInputRef.current?.focus();
  };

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
    productOverride?: Product,
  ) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const productId = patch.productId || item.productId;
        const product =
          productOverride ||
          products.find((p) => p.id === productId);
        return applySaleItemPatch(product, item, patch);
      }),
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

  // Fetch product details when needed
  const fetchProductDetails = async (
    productId: string,
  ): Promise<Product | null> => {
    try {
      const response = await fetch(`/api/inventory/${productId}`);
      if (response.ok) {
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
      }
    } catch (error) {
      console.error("Error fetching product details:", error);
    }
    return null;
  };

  const { subtotal, totalDiscount, total } = calculateSaleCatalogTotals(
    items,
    products
  );

  const hasUnsellableItems = items.some((item) => {
    if (!item.productId) return false;
    const product = products.find((p) => p.id === item.productId);
    if (!product) return false;
    return getItemBaseQuantity(product, item) > product.stock;
  });
  const deductsStock = isInstallment || status === "completed";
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

  const parsedAdjustmentValue = parseFloat(adjustmentInput) || 0;
  const installmentPricing = previewInstallmentPricing(
    total,
    isInstallment,
    pricingAdjustment,
    parsedAdjustmentValue
  );
  const catalogTotal = total;
  const finalTotal = isInstallment ? installmentPricing.finalTotal : total;
  const remainingAmount = Math.max(0, finalTotal - downPayment);

  useEffect(() => {
    if (downPayment > finalTotal) {
      setDownPayment(finalTotal);
    }
  }, [downPayment, finalTotal]);

  const paymentSchedule =
    isInstallment && numberOfInstallments > 0
      ? previewInstallmentSchedule({
          finalTotal,
          downPayment,
          numberOfInstallments,
          frequency,
          startDate,
        })
      : [];
  const installmentAmount = previewAverageInstallmentAmount(
    finalTotal,
    downPayment,
    numberOfInstallments
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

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
    const deductsStock = isInstallment || status === "completed";
    if (unsellable && deductsStock) {
      toast.error(
        "One or more products are out of stock or have insufficient quantity. This sale cannot be completed until stock is available."
      );
      return;
    }

    if (isInstallment && numberOfInstallments < 1) {
      alert("Please enter a valid number of installments");
      return;
    }

    if (isInstallment && downPayment > finalTotal) {
      alert("Down payment cannot exceed the final sale total");
      return;
    }

    if (
      isInstallment &&
      pricingAdjustment === "CUSTOM" &&
      parsedAdjustmentValue <= 0
    ) {
      alert("Please enter a valid custom total for this installment sale");
      return;
    }

    const amountDueNow = isInstallment ? downPayment : finalTotal;
    const requiresPayment = !isInstallment
      ? status === "completed"
      : downPayment > 0;
    if (requiresPayment && amountDueNow > 0 && !salePaymentsMatchDue(payments, amountDueNow)) {
      toast.error(
        "Payment amounts must add up to the amount due before you can complete this sale."
      );
      return;
    }

    setLoading(true);

    try {
      const trimmedForSave = selectedCustomerId
        ? customerName.trim()
        : customerSearchQuery.trim() || customerName.trim();
      const customerNameToSave =
        trimmedForSave || DEFAULT_CUSTOMER_DISPLAY_NAME;

      const response = await fetch("/api/sales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customerId: selectedCustomerId || undefined,
          customerName: customerNameToSave,
          customerEmail: customerEmail || undefined,
          customerPhone: customerPhone || undefined,
          notes,
          status: isInstallment ? "installment" : status,
          payments: salePaymentsForSave(payments),
          items: validItems.map((item) => ({
            ...item,
            saleUnit: item.saleUnit,
          })),
          ...(isInstallment && {
            installmentPlan: {
              downPayment,
              numberOfInstallments,
              frequency,
              startDate,
              pricingAdjustment,
              adjustmentValue:
                pricingAdjustment === "NONE" ? 0 : parsedAdjustmentValue,
            },
          }),
        }),
      });

      if (response.ok) {
        setOpen(false);
        router.refresh();
        onSaleCreated?.();
      } else {
        const error = await response.json();
        alert(error.error || "Failed to create sale");
      }
    } catch (error) {
      console.error("Error creating sale:", error);
      alert("Failed to create sale");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent
        className="max-w-3xl max-h-[90vh] overflow-y-auto"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          window.setTimeout(() => productSearchRefs.current[0]?.focus(), 50);
        }}
      >
        <DialogHeader>
          <DialogTitle>Add New Sale</DialogTitle>
          <DialogDescription>Create a new sales transaction</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 bg-muted/50 p-4 rounded-lg sm:grid-cols-2">
            <div className="space-y-2 relative">
              <Label htmlFor="customerName">Customer Name</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="customerName"
                  ref={customerInputRef}
                  value={customerSearchQuery}
                  onChange={(e) => handleCustomerNameChange(e.target.value)}
                  onFocus={() => {
                    if (customerSuggestions.length > 0) {
                      setShowSuggestions(true);
                    }
                  }}
                  placeholder="Type to search or enter new customer..."
                  className="pl-9 pr-9"
                />
                {selectedCustomerId && (
                  <button
                    type="button"
                    onClick={clearCustomerSelection}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    title="Clear customer selection"
                    aria-label="Clear customer selection"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                {showSuggestions && customerSuggestions.length > 0 && (
                  <div
                    ref={suggestionsRef}
                    className="absolute z-50 w-full mt-1 bg-popover border rounded-md shadow-lg max-h-60 overflow-auto"
                  >
                    {customerSuggestions.map((customer) => (
                      <div
                        key={customer.id}
                        onClick={() => handleCustomerSelect(customer)}
                        className="px-4 py-2 hover:bg-accent cursor-pointer border-b last:border-0"
                      >
                        <div className="font-medium">{customer.name}</div>
                        <div className="text-sm text-muted-foreground">
                          {customer.email && <span>{customer.email}</span>}
                          {customer.email && customer.phone && <span> • </span>}
                          {customer.phone && <span>{customer.phone}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {showSuggestions &&
                  customerSuggestions.length === 0 &&
                  customerSearchQuery.length >= 2 && (
                    <div className="absolute z-50 w-full mt-1 bg-popover border rounded-md shadow-lg p-2 text-sm text-muted-foreground">
                      A new customer will be created.
                    </div>
                  )}
              </div>
              {selectedCustomerId && (
                <p className="text-xs text-muted-foreground">
                  ✓ Existing customer selected
                </p>
              )}
              {isNewCustomer &&
                customerName.length >= 2 &&
                !selectedCustomerId && (
                  <p className="text-xs text-blue-600">
                    ℹ New customer will be created
                  </p>
                )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="customerPhone">Customer Phone</Label>
              <Input
                id="customerPhone"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                disabled={!!selectedCustomerId}
                className={selectedCustomerId ? "bg-muted" : ""}
              />
            </div>
          </div>

          <details
            className="overflow-hidden rounded-lg border border-border bg-muted/30"
            open={moreDetailsOpen}
            onToggle={(e) => setMoreDetailsOpen(e.currentTarget.open)}
          >
            <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
              <span>More</span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                  moreDetailsOpen && "rotate-180",
                )}
                aria-hidden
              />
            </summary>
            <div className="space-y-4 border-t border-border bg-muted/50 p-4">
                <div className="space-y-2">
                  <Label htmlFor="customerEmail">Customer Email</Label>
                  <Input
                    id="customerEmail"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    disabled={!!selectedCustomerId}
                    className={selectedCustomerId ? "bg-muted" : ""}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notes">Notes</Label>
                  <textarea
                    id="notes"
                    className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Additional notes about this sale..."
                  />
                </div>
              </div>
          </details>

          <div className="space-y-2 bg-muted/50 p-4 rounded-lg">
            <div className="flex items-center justify-between">
              <Label>Items</Label>
              <div className="flex gap-2">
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
                {/* <Button type="button" size="sm" onClick={addItem}>
                  Add Item
                </Button> */}
              </div>
            </div>
            {items.map((item, index) => {
              const selectedProduct = products.find(
                (p) => p.id === item.productId,
              );

              return (
                <div key={index} className="space-y-2 border rounded-lg p-4 bg-accent ">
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
                          product,
                        );
                      }}
                      category={
                        selectedCategory && selectedCategory !== "all"
                          ? selectedCategory
                          : undefined
                      }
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
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              onClick={addItem}
            >
              Buy More
            </Button>
          </div>
          <div className="grid gap-4 rounded-lg border bg-muted/50 p-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="saleType">Sale type</Label>
              <Select
                value={isInstallment ? "installment" : "full"}
                onValueChange={(value) => {
                  const next = value === "installment";
                  setIsInstallment(next);
                  if (next) {
                    setStatus("completed");
                  }
                }}
              >
                <SelectTrigger id="saleType">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full">Full payment</SelectItem>
                  <SelectItem value="installment">Installment</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select
                value={isInstallment ? "installment" : status}
                onValueChange={setStatus}
                disabled={isInstallment}
              >
                <SelectTrigger id="status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  {isInstallment && (
                    <SelectItem value="installment">Installment</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
          {isInstallment && (
            <div className="space-y-4 rounded-lg border bg-muted/50 p-4">
              <div className="text-sm font-semibold">Installment plan</div>
              <div className="space-y-3 rounded-md border bg-background p-3">
                <div className="text-sm font-medium">Pricing</div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="pricingAdjustment">Pricing rule</Label>
                    <Select
                      value={pricingAdjustment}
                      onValueChange={(value) => {
                        setPricingAdjustment(
                          value as InstallmentPricingAdjustmentType,
                        );
                        setAdjustmentInput("");
                      }}
                    >
                      <SelectTrigger id="pricingAdjustment">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INSTALLMENT_PRICING_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {pricingAdjustment !== "NONE" && (
                    <div className="space-y-2">
                      <Label htmlFor="adjustmentInput">
                        {pricingAdjustment === "MARKUP_PERCENT" ||
                        pricingAdjustment === "DISCOUNT_PERCENT"
                          ? "Percentage"
                          : pricingAdjustment === "CUSTOM"
                            ? "Custom total"
                            : "Amount"}
                      </Label>
                      <Input
                        id="adjustmentInput"
                        type="number"
                        min="0"
                        step={
                          pricingAdjustment === "MARKUP_PERCENT" ||
                          pricingAdjustment === "DISCOUNT_PERCENT"
                            ? "0.1"
                            : "0.01"
                        }
                        value={adjustmentInput}
                        onChange={(e) => setAdjustmentInput(e.target.value)}
                        placeholder={
                          pricingAdjustment === "CUSTOM"
                            ? formatCurrency(catalogTotal)
                            : pricingAdjustment.includes("PERCENT")
                              ? "10"
                              : "100"
                        }
                      />
                    </div>
                  )}
                </div>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Catalog total</span>
                    <span>{formatCurrency(catalogTotal)}</span>
                  </div>
                  {installmentPricing.adjustmentAmount !== 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {installmentPricing.adjustmentAmount > 0
                          ? "Installment markup"
                          : "Installment discount"}
                      </span>
                      <span
                        className={
                          installmentPricing.adjustmentAmount > 0
                            ? "text-orange-600"
                            : "text-green-600"
                        }
                      >
                        {installmentPricing.adjustmentAmount > 0 ? "+" : "-"}
                        {formatCurrency(
                          Math.abs(installmentPricing.adjustmentAmount),
                        )}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t pt-1 font-medium">
                    <span>Final sale total</span>
                    <span>{formatCurrency(finalTotal)}</span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="downPayment">Down payment</Label>
                  <Input
                    id="downPayment"
                    type="number"
                    min="0"
                    max={finalTotal}
                    step="0.01"
                    value={downPayment === 0 ? "" : downPayment}
                    placeholder="0"
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDownPayment(
                        raw === ""
                          ? 0
                          : Math.min(finalTotal, parseFloat(raw) || 0),
                      );
                    }}
                  />
                  <p className="text-xs text-muted-foreground">
                    Remaining: {formatCurrency(remainingAmount)}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="numberOfInstallments">
                    Number of installments
                  </Label>
                  <Input
                    id="numberOfInstallments"
                    type="number"
                    min="1"
                    max="60"
                    value={numericInputValue(numberOfInstallments)}
                    onChange={(e) =>
                      setNumberOfInstallments(parseIntInput(e.target.value, 0))
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="frequency">Payment frequency</Label>
                  <Select value={frequency} onValueChange={setFrequency}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="bi-weekly">Bi-Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="startDate">Start date</Label>
                  <Input
                    id="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Payment schedule</Label>
                <div className="max-h-40 overflow-y-auto rounded-md border p-2">
                  <div className="space-y-1 text-sm">
                    {paymentSchedule.map((payment) => (
                      <div
                        key={payment.installmentNumber}
                        className="flex items-center justify-between border-b py-1 last:border-0"
                      >
                        <span>
                          Installment {payment.installmentNumber} - Due:{" "}
                          {formatDate(payment.dueDate)}
                        </span>
                        <span className="font-medium">
                          {formatCurrency(payment.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex justify-between border-t pt-2 text-sm font-medium">
                  <span>Per installment</span>
                  <span>{formatCurrency(installmentAmount)}</span>
                </div>
              </div>
            </div>
          )}
          <div className="border-t pt-4 space-y-2 bg-muted/50 p-4 rounded-lg">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal:</span>
              <span className="font-medium">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Total Discount:</span>
              <span className="font-medium text-red-600">
                -{formatCurrency(totalDiscount)}
              </span>
            </div>
            {isInstallment ? (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Catalog total:</span>
                  <span className="font-medium">
                    {formatCurrency(catalogTotal)}
                  </span>
                </div>
                {installmentPricing.adjustmentAmount !== 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">
                      {installmentPricing.adjustmentAmount > 0
                        ? "Installment markup:"
                        : "Installment discount:"}
                    </span>
                    <span
                      className={`font-medium ${
                        installmentPricing.adjustmentAmount > 0
                          ? "text-orange-600"
                          : "text-green-600"
                      }`}
                    >
                      {installmentPricing.adjustmentAmount > 0 ? "+" : "-"}
                      {formatCurrency(
                        Math.abs(installmentPricing.adjustmentAmount)
                      )}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold border-t pt-2 sm:text-lg">
                  <span>Final total:</span>
                  <span>{formatCurrency(finalTotal)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-base font-bold border-t pt-2 sm:text-lg">
                <span>Total:</span>
                <span>{formatCurrency(total)}</span>
              </div>
            )}
          </div>
          <SalePaymentsEditor
            amountDue={isInstallment ? downPayment : finalTotal}
            payments={payments}
            onChange={setPayments}
            formatCurrency={formatCurrency}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading || (hasUnsellableItems && deductsStock) || ((isInstallment ? downPayment : finalTotal) > 0 && (isInstallment || status === "completed") && !salePaymentsMatchDue(payments, isInstallment ? downPayment : finalTotal))}>
              {loading ? "Creating..." : "Create Sale"}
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
