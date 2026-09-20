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

export function productSoldDeleteMessage(productName: string, saleCount: number) {
  const history = saleCount === 1 ? "1 sale" : `${saleCount} sales`;
  return `"${productName}" cannot be deleted because it is recorded on ${history}. Sales history keeps this product on file.`;
}

export function isProductSaleRelationError(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2003" && error.code !== "P2014") return false;
  const meta = JSON.stringify(error.meta ?? {}).toLowerCase();
  return meta.includes("saleitem") || meta.includes("productid");
}
