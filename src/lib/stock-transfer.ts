import { prisma } from "./prisma";
import { assertUserCanAccessBranch } from "./branch";
import type { Permission, Role } from "@prisma/client";
import { decrementBranchStock, incrementBranchStock } from "./branch-inventory";
import { syncProductStockFromBranches } from "./branch-bootstrap";

export class StockTransferError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
    this.name = "StockTransferError";
  }
}

export async function executeStockTransfer(input: {
  organizationId: string;
  userId: string;
  role: Role;
  permissions: Permission[];
  fromBranchId: string;
  toBranchId: string;
  productId: string;
  quantity: number;
  note?: string | null;
}) {
  const quantity = Math.floor(input.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new StockTransferError("Enter a quantity greater than zero");
  }
  if (input.fromBranchId === input.toBranchId) {
    throw new StockTransferError("Choose a different destination branch");
  }

  await assertUserCanAccessBranch(
    input.organizationId,
    input.userId,
    input.role,
    input.permissions,
    input.fromBranchId
  );
  await assertUserCanAccessBranch(
    input.organizationId,
    input.userId,
    input.role,
    input.permissions,
    input.toBranchId
  );

  const product = await prisma.product.findFirst({
    where: { id: input.productId, organizationId: input.organizationId },
    select: { id: true, name: true },
  });
  if (!product) {
    throw new StockTransferError("Product not found", 404);
  }

  const [fromBranch, toBranch] = await Promise.all([
    prisma.branch.findFirst({
      where: {
        id: input.fromBranchId,
        organizationId: input.organizationId,
        isActive: true,
      },
    }),
    prisma.branch.findFirst({
      where: {
        id: input.toBranchId,
        organizationId: input.organizationId,
        isActive: true,
      },
    }),
  ]);
  if (!fromBranch || !toBranch) {
    throw new StockTransferError("Branch not found", 404);
  }

  const deducted = await decrementBranchStock(
    input.fromBranchId,
    input.productId,
    quantity
  );
  if (!deducted) {
    throw new StockTransferError(
      `Not enough stock at ${fromBranch.name} for ${product.name}`
    );
  }

  try {
    await incrementBranchStock(input.toBranchId, input.productId, quantity);
  } catch (error) {
    await incrementBranchStock(input.fromBranchId, input.productId, quantity);
    throw error;
  }

  await syncProductStockFromBranches(input.productId);

  const transfer = await prisma.stockTransfer.create({
    data: {
      organizationId: input.organizationId,
      fromBranchId: input.fromBranchId,
      toBranchId: input.toBranchId,
      productId: input.productId,
      quantity,
      note: input.note?.trim() || null,
      createdById: input.userId,
    },
    include: {
      fromBranch: { select: { id: true, name: true } },
      toBranch: { select: { id: true, name: true } },
      product: { select: { id: true, name: true, sku: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });

  return transfer;
}