export const PLATFORM_CURRENCIES = [
  { code: "GHS", label: "GHS — Ghana Cedis (₵)", symbol: "₵" },
  { code: "NGN", label: "NGN — Nigerian Naira (₦)", symbol: "₦" },
  { code: "USD", label: "USD — US Dollar ($)", symbol: "$" },
  { code: "EUR", label: "EUR — Euro (€)", symbol: "€" },
  { code: "GBP", label: "GBP — British Pound (£)", symbol: "£" },
] as const;

export type PlatformCurrencyCode = (typeof PLATFORM_CURRENCIES)[number]["code"];

export function getCurrencyMeta(code: string) {
  return (
    PLATFORM_CURRENCIES.find((c) => c.code === code) ?? {
      code,
      label: code,
      symbol: code,
    }
  );
}

/** Amounts are stored in smallest unit (pesewas / kobo / cents). */
export function formatPlatformMoney(
  amountSmallestUnit: number,
  currency = "GHS"
): string {
  const meta = getCurrencyMeta(currency);
  const major = amountSmallestUnit / 100;
  return `${meta.symbol}${major.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatMajorMoney(amount: number, currency = "GHS"): string {
  const meta = getCurrencyMeta(currency);
  return `${meta.symbol}${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
