"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { useSystemSettings } from "@/hooks/useSystemSettings";
import { SYSTEM_NAME } from "@/lib/branding";
import { Printer, X } from "lucide-react";
import { InstallmentPricingBreakdown } from "./InstallmentPricingBreakdown";
import type { InstallmentPricingAdjustment } from "@prisma/client";
import { Permission } from "@prisma/client";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/lib/permissions";
import {
  formatPaymentMethodLabel,
  getVisibleSalePayments,
} from "@/lib/sale-payments";
import {
  formatSaleUnitLabel,
  saleLineReceiptAmounts,
} from "@/lib/sale-receipt";

interface Sale {
  id: string;
  saleNumber: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  totalAmount: number;
  saleDate: string;
  status: string;
  paymentMethod?: string;
  notes?: string;
  payments?: Array<{ method: string; amount: number }>;
  items: Array<{
    productId?: string;
    product: {
      id?: string;
      name: string;
      sku: string;
    };
    quantity: number;
    saleUnit?: string;
    baseQuantity?: number;
    price: number;
    discount: number;
    subtotal: number;
  }>;
  user?: {
    name: string;
    email: string;
  };
  branch?: {
    id: string;
    name: string;
  } | null;
  installmentPlan?: {
    catalogTotal: number;
    pricingAdjustment: InstallmentPricingAdjustment;
    adjustmentValue: number | null;
    adjustmentAmount: number;
    totalAmount: number;
    collected?: number;
    remaining?: number;
  } | null;
}

interface SaleDetailsModalProps {
  sale: Sale | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProductClick?: (productId: string) => void;
  productLoadingId?: string | null;
}

export function SaleDetailsModal({
  sale,
  open,
  onOpenChange,
  onProductClick,
  productLoadingId = null,
}: SaleDetailsModalProps) {
  const formatCurrency = useCurrency();
  const { settings } = useSystemSettings();
  const { data: session } = useSession();
  const settingShowDiscount = settings?.showReceiptDiscount !== false;
  const [showDiscountOnReceipt, setShowDiscountOnReceipt] =
    useState(settingShowDiscount);

  const canToggleReceiptDiscount = hasPermission(
    session?.user?.permissions || [],
    Permission.TOGGLE_RECEIPT_DISCOUNT
  );

  useEffect(() => {
    if (open) {
      setShowDiscountOnReceipt(settings?.showReceiptDiscount !== false);
    }
  }, [open, sale?.id, settings?.showReceiptDiscount]);

  const resetReceiptToggle = () => {
    setShowDiscountOnReceipt(settings?.showReceiptDiscount !== false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetReceiptToggle();
    }
    onOpenChange(nextOpen);
  };

  if (!sale) return null;

  const companyName = settings?.companyName || SYSTEM_NAME;
  const businessAddress = settings?.businessAddress || "Suhum, Eastern Region";
  const businessPhone = settings?.businessPhone || "0546880541 / 0550127317";
  const itemsSubtotal = sale.items.reduce((sum, item) => sum + item.subtotal, 0);
  const visiblePayments = getVisibleSalePayments(sale);

  const handlePrint = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const discountColumn = showDiscountOnReceipt
      ? "<th>Discount</th>"
      : "";
    const itemRows = sale.items
      .map((item) => {
        const amounts = saleLineReceiptAmounts(item, {
          showDiscount: showDiscountOnReceipt,
          saleTotal: sale.totalAmount,
          itemsSubtotal,
        });
        const unit = formatSaleUnitLabel(item.saleUnit);
        const discountCell = showDiscountOnReceipt
          ? `<td>${
              amounts.discount < 0 ? "+" : amounts.discount > 0 ? "-" : ""
            }${formatCurrency(Math.abs(amounts.discount))}</td>`
          : "";
        return `
                <tr>
                  <td>${item.product.name} (${item.product.sku})</td>
                  <td>${item.quantity}</td>
                  <td>${unit}</td>
                  <td>${formatCurrency(amounts.unitPrice)}</td>
                  ${discountCell}
                  <td>${formatCurrency(amounts.subtotal)}</td>
                </tr>`;
      })
      .join("");

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt - ${sale.saleNumber}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              max-width: 600px;
              margin: 0 auto;
              padding: 20px;
            }
            .header {
              text-align: center;
              border-bottom: 2px solid #000;
              padding-bottom: 20px;
              margin-bottom: 20px;
            }
            .info {
              margin-bottom: 20px;
            }
            .info-row {
              display: flex;
              justify-content: space-between;
              margin-bottom: 5px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 20px;
            }
            th, td {
              padding: 8px;
              text-align: left;
              border-bottom: 1px solid #ddd;
            }
            th {
              background-color: #f2f2f2;
            }
            .total {
              text-align: right;
              font-size: 18px;
              font-weight: bold;
              margin-top: 20px;
              padding-top: 10px;
              border-top: 2px solid #000;
            }
            .footer {
              text-align: center;
              margin-top: 30px;
              padding-top: 20px;
              border-top: 1px solid #ddd;
              color: #666;
            }
            @media print {
              body {
                padding: 0;
              }
              .no-print {
                display: none;
              }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${companyName}</h1>
            ${businessAddress ? `<p>${businessAddress}</p>` : ""}
            ${businessPhone ? `<p>Tel: ${businessPhone}</p>` : ""}
            <p style="margin-top: 10px; font-weight: bold;">Sales Receipt</p>
            <p>${sale.saleNumber}</p>
          </div>
          <div class="info">
            <div class="info-row">
              <strong>Date:</strong> ${formatDate(sale.saleDate)}
            </div>
            <div class="info-row">
              <strong>Customer:</strong> ${sale.customerName}
            </div>
            ${sale.customerEmail ? `<div class="info-row"><strong>Email:</strong> ${sale.customerEmail}</div>` : ""}
            ${sale.customerPhone ? `<div class="info-row"><strong>Phone:</strong> ${sale.customerPhone}</div>` : ""}
            <div class="info-row">
              <strong>Status:</strong> ${sale.status}
            </div>
            ${sale.branch?.name ? `<div class="info-row"><strong>Branch:</strong> ${sale.branch.name}</div>` : ""}
            ${visiblePayments.length
              ? `<div class="info-row"><strong>Payment:</strong></div>
                ${visiblePayments
                  .map(
                    (payment) =>
                      `<div class="info-row"><span>${formatPaymentMethodLabel(payment.method)}</span><span>${formatCurrency(payment.amount)}</span></div>`
                  )
                  .join("")}`
              : ""}
            ${sale.notes ? `<div class="info-row"><strong>Notes:</strong> ${sale.notes}</div>` : ""}
          </div>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Qty</th>
                <th>Per</th>
                <th>Price</th>
                ${discountColumn}
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${itemRows}
            </tbody>
          </table>
          <div class="total">
            Total: ${formatCurrency(sale.totalAmount)}
          </div>
          <div class="footer">
            <p>Thank you for your business!</p>
            ${sale.user ? `<p>Processed by: ${sale.user.name}</p>` : ""}
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
      resetReceiptToggle();
    }, 250);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Sale Details - {sale.saleNumber}</DialogTitle>
          <DialogDescription>Complete information about this sale</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="border-b pb-4 text-center">
            <h2 className="text-base font-semibold tracking-tight sm:text-xl">{companyName}</h2>
            {businessAddress && (
              <p className="text-sm text-muted-foreground">{businessAddress}</p>
            )}
            {businessPhone && (
              <p className="text-sm text-muted-foreground">Tel: {businessPhone}</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h3 className="font-semibold mb-2">Customer Information</h3>
              <div className="space-y-1 text-sm">
                <p><strong>Name:</strong> {sale.customerName}</p>
                {sale.customerEmail && (
                  <p><strong>Email:</strong> {sale.customerEmail}</p>
                )}
                {sale.customerPhone && (
                  <p><strong>Phone:</strong> {sale.customerPhone}</p>
                )}
              </div>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Sale Information</h3>
              <div className="space-y-1 text-sm">
                <p><strong>Date:</strong> {formatDate(sale.saleDate)}</p>
                {sale.branch?.name ? (
                  <p><strong>Branch:</strong> {sale.branch.name}</p>
                ) : null}
                <p><strong>Status:</strong>
                  <span
                    className={`ml-2 inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                      sale.status === "completed"
                        ? "bg-green-500/20 text-green-500"
                        : sale.status === "cancelled" || sale.status === "returned"
                        ? "bg-red-500/20 text-red-500"
                        : "bg-yellow-500/20 text-yellow-500"
                    }`}
                  >
                    {sale.status}
                  </span>
                </p>
                {visiblePayments.length > 0 && (
                  <div className="space-y-1">
                    <p><strong>Payment:</strong></p>
                    {visiblePayments.map((payment) => (
                      <p key={`${payment.method}-${payment.amount}`} className="flex justify-between gap-4 pl-0">
                        <span>{formatPaymentMethodLabel(payment.method)}</span>
                        <span>{formatCurrency(payment.amount)}</span>
                      </p>
                    ))}
                  </div>
                )}
                {sale.user && (
                  <p><strong>Processed by:</strong> {sale.user.name}</p>
                )}
              </div>
            </div>
          </div>
          {sale.installmentPlan && (
            <InstallmentPricingBreakdown
              plan={sale.installmentPlan}
              itemsSubtotal={itemsSubtotal}
            />
          )}
          <div>
            <h3 className="font-semibold mb-2">Items</h3>
            <div className="border rounded-lg">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-3">Product</th>
                    <th className="text-left p-3">SKU</th>
                    <th className="text-right p-3">Quantity</th>
                    <th className="text-right p-3">Per</th>
                    <th className="text-right p-3">Price</th>
                    <th className="text-right p-3">Discount</th>
                    <th className="text-right p-3">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {sale.items.map((item, index) => {
                    const productId =
                      item.productId || item.product.id || null;
                    const canOpenProduct =
                      Boolean(onProductClick) && Boolean(productId);
                    return (
                    <tr key={index} className="border-b">
                      <td className="p-3">
                        {canOpenProduct ? (
                          <button
                            type="button"
                            className="text-left font-medium text-primary underline-offset-2 hover:underline"
                            disabled={productLoadingId === productId}
                            onClick={() => onProductClick?.(productId!)}
                          >
                            {item.product.name}
                          </button>
                        ) : (
                          item.product.name
                        )}
                      </td>
                      <td className="p-3 text-muted-foreground">{item.product.sku}</td>
                      <td className="p-3 text-right tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="p-3 text-right">
                        {formatSaleUnitLabel(item.saleUnit)}
                      </td>
                      <td className="p-3 text-right">{formatCurrency(item.price)}</td>
                      <td
                        className={`p-3 text-right ${
                          (item.discount || 0) < 0
                            ? "text-green-600"
                            : (item.discount || 0) > 0
                              ? "text-red-600"
                              : ""
                        }`}
                      >
                        {(item.discount || 0) < 0 ? "+" : (item.discount || 0) > 0 ? "-" : ""}
                        {formatCurrency(Math.abs(item.discount || 0))}
                      </td>
                      <td className="p-3 text-right font-medium">
                        {formatCurrency(item.subtotal)}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted">
                    <td colSpan={6} className="p-3 text-right font-semibold">
                      Total:
                    </td>
                    <td className="p-3 text-right font-bold text-lg">
                      {formatCurrency(sale.totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-muted-foreground">
              <p>Thank you for your business!</p>
              {sale.user && <p className="mt-1">Processed by: {sale.user.name}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="showDiscountOnReceipt"
                  checked={showDiscountOnReceipt}
                  disabled={!canToggleReceiptDiscount}
                  onCheckedChange={(checked) =>
                    setShowDiscountOnReceipt(checked === true)
                  }
                />
                <Label
                  htmlFor="showDiscountOnReceipt"
                  className={`text-sm ${
                    canToggleReceiptDiscount
                      ? "cursor-pointer"
                      : "cursor-not-allowed text-muted-foreground"
                  }`}
                >
                  Show discount/markup
                </Label>
              </div>
              <Button variant="outline" onClick={handlePrint}>
                <Printer className="mr-2 h-4 w-4" />
                Print Receipt
              </Button>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                <X className="mr-2 h-4 w-4" />
                Close
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
