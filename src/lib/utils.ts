import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Round to 2 decimal places for currency math. */
export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/** Remaining due on an installment line (amount minus paid). */
export function installmentDue(amount: number, paidAmount: number): number {
  return roundMoney(amount - paidAmount);
}

/** Display value for numeric inputs that allow clearing while typing. */
export function numericInputValue(value: number, emptyWhenZero = true): string | number {
  if (emptyWhenZero && value <= 0) return "";
  return value;
}

/** Parse integer input; empty string maps to `emptyValue` (default 0). */
export function parseIntInput(raw: string, emptyValue = 0): number {
  if (raw === "") return emptyValue;
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) ? emptyValue : parsed;
}

// Format currency with optional currency code (defaults to USD)
export function formatCurrency(
  amount: number,
  currency: string = "USD"
): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency,
  }).format(amount);
}

// Format date with optional format (defaults to US format)
export function formatDate(
  date: Date | string | null | undefined,
  dateFormat: string = "MM/DD/YYYY",
  timeFormat: string = "12h"
): string {
  if (date == null || date === "") return "—";

  const dateObj = new Date(date);
  if (Number.isNaN(dateObj.getTime())) return "—";

  // Handle different date formats
  let options: Intl.DateTimeFormatOptions = {};

  switch (dateFormat) {
    case "DD/MM/YYYY":
      options = { day: "2-digit", month: "2-digit", year: "numeric" };
      break;
    case "YYYY-MM-DD":
      options = { year: "numeric", month: "2-digit", day: "2-digit" };
      break;
    case "DD MMM YYYY":
      options = { day: "numeric", month: "short", year: "numeric" };
      break;
    case "MM/DD/YYYY":
    default:
      options = { month: "short", day: "numeric", year: "numeric" };
      break;
  }

  return new Intl.DateTimeFormat("en-US", options).format(dateObj);
}

// Format date and time together
export function formatDateTime(
  date: Date | string | null | undefined,
  dateFormat: string = "MM/DD/YYYY",
  timeFormat: string = "12h"
): string {
  if (date == null || date === "") return "—";

  const dateObj = new Date(date);
  if (Number.isNaN(dateObj.getTime())) return "—";

  let dateOptions: Intl.DateTimeFormatOptions = {};
  let timeOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
    hour12: timeFormat === "12h",
  };

  switch (dateFormat) {
    case "DD/MM/YYYY":
      dateOptions = { day: "2-digit", month: "2-digit", year: "numeric" };
      break;
    case "YYYY-MM-DD":
      dateOptions = { year: "numeric", month: "2-digit", day: "2-digit" };
      break;
    case "DD MMM YYYY":
      dateOptions = { day: "numeric", month: "short", year: "numeric" };
      break;
    case "MM/DD/YYYY":
    default:
      dateOptions = { month: "short", day: "numeric", year: "numeric" };
      break;
  }

  const dateStr = new Intl.DateTimeFormat("en-US", dateOptions).format(dateObj);
  const timeStr = new Intl.DateTimeFormat("en-US", timeOptions).format(dateObj);

  return `${dateStr} ${timeStr}`;
}

export function calculatePercentageChange(
  current: number,
  previous: number
): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}
