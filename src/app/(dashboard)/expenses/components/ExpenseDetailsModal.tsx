"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useCurrency } from "@/hooks/useCurrency";
import { formatDate } from "@/lib/utils";
import { formatExpenseCategoryLabel } from "@/lib/expenses";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import type { ExpenseRecord } from "./ExpenseFormDialog";
import { Edit } from "lucide-react";

interface ExpenseDetailsModalProps {
  expense: ExpenseRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canEdit?: boolean;
  onEdit?: (expense: ExpenseRecord) => void;
}

export function ExpenseDetailsModal({
  expense,
  open,
  onOpenChange,
  canEdit = false,
  onEdit,
}: ExpenseDetailsModalProps) {
  const formatCurrency = useCurrency();

  if (!expense) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Expense details</DialogTitle>
          <DialogDescription>
            {formatExpenseCategoryLabel(expense.category)} ·{" "}
            {formatDate(expense.date)}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <DetailTile label="Date" value={formatDate(expense.date)} />
          <DetailTile
            label="Amount"
            value={formatCurrency(expense.amount)}
          />
          <DetailTile
            label="Category"
            value={formatExpenseCategoryLabel(expense.category)}
          />
          <DetailTile
            label="Paid with"
            value={
              expense.paymentMethod
                ? formatPaymentMethodLabel(expense.paymentMethod)
                : "—"
            }
          />
          <DetailTile
            label="Branch"
            value={expense.branch?.name ?? "—"}
          />
          <DetailTile
            label="Recorded by"
            value={expense.user?.name ?? "—"}
          />
          <DetailTile
            label="Recorded on"
            value={formatDate(expense.createdAt)}
          />
        </div>

        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <p className="text-[0.65rem] font-medium text-muted-foreground sm:text-xs">
            Notes
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
            {expense.notes?.trim() ? expense.notes : "—"}
          </p>
        </div>

        {canEdit && onEdit ? (
          <div className="flex justify-end border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => {
                onOpenChange(false);
                onEdit(expense);
              }}
            >
              <Edit className="h-4 w-4" />
              Edit expense
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function DetailTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
      <p className="text-[0.65rem] font-medium text-muted-foreground sm:text-xs">
        {label}
      </p>
      <p className="mt-0.5 break-words text-sm font-semibold">{value}</p>
    </div>
  );
}
