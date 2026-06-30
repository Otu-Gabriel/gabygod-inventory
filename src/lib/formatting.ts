import { getOrganizationSettings } from "./settings";
import {
  formatCurrency as baseFormatCurrency,
  formatDate as baseFormatDate,
  formatDateTime as baseFormatDateTime,
} from "./utils";

// Server-side formatting functions that use organization settings
export async function formatCurrencyWithSettings(
  amount: number,
  organizationId?: string
): Promise<string> {
  const settings = organizationId
    ? await getOrganizationSettings(organizationId)
    : { currency: "NGN", dateFormat: "MM/DD/YYYY", timeFormat: "12h" as const };
  return baseFormatCurrency(amount, settings.currency);
}

export async function formatDateWithSettings(
  date: Date | string,
  organizationId?: string
): Promise<string> {
  const settings = organizationId
    ? await getOrganizationSettings(organizationId)
    : { currency: "NGN", dateFormat: "MM/DD/YYYY", timeFormat: "12h" as const };
  return baseFormatDate(date, settings.dateFormat, settings.timeFormat);
}

export async function formatDateTimeWithSettings(
  date: Date | string,
  organizationId?: string
): Promise<string> {
  const settings = organizationId
    ? await getOrganizationSettings(organizationId)
    : { currency: "NGN", dateFormat: "MM/DD/YYYY", timeFormat: "12h" as const };
  return baseFormatDateTime(date, settings.dateFormat, settings.timeFormat);
}
