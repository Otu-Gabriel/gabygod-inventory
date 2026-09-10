import { Prisma } from "@prisma/client";
import { TenantAccessError } from "@/lib/tenant";

/** Read a user-facing message from a failed fetch `Response`. */
export async function readApiError(
  response: Response,
  fallback = "Something went wrong. Please try again."
): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.error === "string" && data.error.trim()) {
      return data.error;
    }
    if (typeof data?.message === "string" && data.message.trim()) {
      return data.message;
    }
  } catch {
    // ignore JSON parse errors
  }

  switch (response.status) {
    case 401:
      return "You are not signed in or do not have permission for this action.";
    case 403:
      return "You do not have permission to perform this action.";
    case 404:
      return "The requested resource was not found.";
    case 409:
      return "This record already exists.";
    case 413:
      return "The uploaded file is too large.";
    case 429:
      return "Too many requests. Please wait a moment and try again.";
    default:
      return fallback;
  }
}

export function prismaUniqueViolationMessage(
  error: Prisma.PrismaClientKnownRequestError
): string | null {
  const target = error.meta?.target;
  const fields = Array.isArray(target)
    ? target.map(String)
    : typeof target === "string"
      ? [target]
      : [];

  if (fields.some((f) => f.includes("sku"))) {
    return "A product with this SKU already exists. Use a different SKU.";
  }
  if (fields.some((f) => f.includes("name"))) {
    return "A record with this name already exists.";
  }
  return "This record already exists.";
}

/** Map server/API errors to a safe message for UI display. */
export function toUserFacingError(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (error instanceof TenantAccessError) {
    return error.message;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return prismaUniqueViolationMessage(error) ?? fallback;
    }
    if (error.code === "P2003") {
      return "A related record is missing or invalid. Refresh and try again.";
    }
    if (error.code === "P2025") {
      return "The record could not be found. It may have been removed.";
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
}
