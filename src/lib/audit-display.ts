/** Client-safe helpers for rendering audit log text with the live system currency. */

type AuditDetails = Record<string, unknown> | null | undefined;

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

/**
 * Prefer rebuilding money-bearing descriptions from stored numeric details so
 * the history UI always matches the organization's current currency setting.
 */
export function formatAuditDescription(
  log: {
    action: string;
    entity: string;
    description: string;
    details?: AuditDetails;
  },
  formatCurrency: (amount: number) => string
): string {
  const details =
    log.details && typeof log.details === "object" && !Array.isArray(log.details)
      ? (log.details as Record<string, unknown>)
      : {};

  const amount = asNumber(details.amount);
  const totalAmount = asNumber(details.totalAmount);
  const saleNumber = asString(details.saleNumber);
  const category = asString(details.category);

  if (log.entity === "SALE" && log.action === "CREATE" && totalAmount != null) {
    const numberLabel = saleNumber ?? "sale";
    return `Created sale: ${numberLabel} (Total: ${formatCurrency(totalAmount)})`;
  }

  if (log.entity === "INSTALLMENT_PAYMENT" && amount != null) {
    return `Recorded payment: ${formatCurrency(amount)}`;
  }

  if (log.entity === "EXPENSE" && amount != null && category) {
    if (log.action === "CREATE") {
      return `Recorded expense: ${category} (${formatCurrency(amount)})`;
    }
    if (log.action === "UPDATE") {
      return `Updated expense: ${category} (${formatCurrency(amount)})`;
    }
    if (log.action === "DELETE") {
      return `Deleted expense: ${category} (${formatCurrency(amount)})`;
    }
  }

  return log.description;
}
