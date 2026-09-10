import { Prisma } from "@prisma/client";
import { toUserFacingError } from "@/lib/api-errors";

export function inventoryCreateErrorMessage(error: unknown): string {
  const base = toUserFacingError(error, "Failed to create product. Please try again.");

  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("plan limit") || msg.includes("not available on your plan")) {
      return error.message;
    }
    if (msg.includes("variation")) {
      return error.message;
    }
  }

  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return "A product with this SKU already exists. Choose a different SKU.";
  }

  return base;
}
