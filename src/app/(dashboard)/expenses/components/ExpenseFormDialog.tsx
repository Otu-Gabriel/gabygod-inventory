"use client";

import { useEffect, useState, type ReactNode } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";
import {
  EXPENSE_CATEGORIES,
  MAX_EXPENSE_NOTES_LENGTH,
  expenseDateToInputValue,
  isPresetExpenseCategory,
} from "@/lib/expenses";
import { SALE_PAYMENT_METHODS } from "@/lib/sale-payments";

export type ExpenseRecord = {
  id: string;
  date: string;
  amount: number;
  category: string;
  notes: string | null;
  paymentMethod: string | null;
  createdAt: string;
  user: { id: string; name: string };
  branch?: { id: string; name: string } | null;
};

type ExpenseFormDialogProps = {
  children?: ReactNode;
  expense?: ExpenseRecord | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSuccess?: () => void;
};

const emptyForm = {
  date: expenseDateToInputValue(new Date()),
  amount: "",
  category: "rent",
  customCategory: "",
  notes: "",
  paymentMethod: "none",
};

export function ExpenseFormDialog({
  children,
  expense,
  open: controlledOpen,
  onOpenChange,
  onSuccess,
}: ExpenseFormDialogProps) {
  const isEdit = Boolean(expense);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    if (!open) return;
    if (expense) {
      const preset = isPresetExpenseCategory(expense.category);
      setFormData({
        date: expenseDateToInputValue(expense.date),
        amount: String(expense.amount),
        category: preset ? expense.category : "other",
        customCategory: preset ? "" : expense.category,
        notes: expense.notes ?? "",
        paymentMethod: expense.paymentMethod ?? "none",
      });
      return;
    }
    setFormData({
      ...emptyForm,
      date: expenseDateToInputValue(new Date()),
    });
  }, [open, expense]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const category =
      formData.category === "other" && formData.customCategory.trim()
        ? formData.customCategory.trim()
        : formData.category;

    setLoading(true);
    try {
      const response = await fetch(
        isEdit ? `/api/expenses/${expense!.id}` : "/api/expenses",
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: formData.date,
            amount: Number.parseFloat(formData.amount),
            category,
            notes: formData.notes.trim() || null,
            paymentMethod:
              formData.paymentMethod === "none" ? null : formData.paymentMethod,
          }),
        },
      );

      if (response.ok) {
        toast.success(isEdit ? "Expense updated" : "Expense recorded");
        setOpen(false);
        onSuccess?.();
      } else {
        toast.error(
          await readApiError(
            response,
            isEdit ? "Failed to update expense" : "Failed to record expense",
          ),
        );
      }
    } catch {
      toast.error("Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit expense" : "Add expense"}</DialogTitle>
          <DialogDescription>
            Operating costs for the business. These reduce net profit, not
            product cost or cash received.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="expense-date">Date *</Label>
              <Input
                id="expense-date"
                type="date"
                value={formData.date}
                onChange={(e) =>
                  setFormData({ ...formData, date: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-amount">Amount *</Label>
              <Input
                id="expense-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={formData.amount}
                onChange={(e) =>
                  setFormData({ ...formData, amount: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-category">Category *</Label>
              <Select
                value={formData.category}
                onValueChange={(value) =>
                  setFormData({ ...formData, category: value })
                }
              >
                <SelectTrigger id="expense-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-method">Paid with</Label>
              <Select
                value={formData.paymentMethod}
                onValueChange={(value) =>
                  setFormData({ ...formData, paymentMethod: value })
                }
              >
                <SelectTrigger id="expense-method">
                  <SelectValue placeholder="Optional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not specified</SelectItem>
                  {SALE_PAYMENT_METHODS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {formData.category === "other" ? (
            <div className="space-y-2">
              <Label htmlFor="expense-custom-category">Custom category</Label>
              <Input
                id="expense-custom-category"
                value={formData.customCategory}
                onChange={(e) =>
                  setFormData({ ...formData, customCategory: e.target.value })
                }
                placeholder="e.g. Maintenance"
              />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="expense-notes">Notes</Label>
            <Textarea
              id="expense-notes"
              value={formData.notes}
              maxLength={MAX_EXPENSE_NOTES_LENGTH}
              onChange={(e) =>
                setFormData({ ...formData, notes: e.target.value })
              }
              placeholder="Optional details"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving
                </>
              ) : isEdit ? (
                "Save changes"
              ) : (
                "Record expense"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
