import { prisma } from "./prisma";

const DEFAULT_BRANCH_NAME = "Main";

/** Ensure every org has at least one default branch and backfill branch stock from catalog. */
export async function ensureOrganizationBranches(organizationId: string) {
  let branch = await prisma.branch.findFirst({
    where: { organizationId, isDefault: true, isActive: true },
  });

  if (!branch) {
    branch = await prisma.branch.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { createdAt: "asc" },
    });
  }

  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        organizationId,
        name: DEFAULT_BRANCH_NAME,
        isDefault: true,
        isActive: true,
      },
    });
  } else if (!branch.isDefault) {
    await prisma.branch.updateMany({
      where: { organizationId, isDefault: true },
      data: { isDefault: false },
    });
    branch = await prisma.branch.update({
      where: { id: branch.id },
      data: { isDefault: true },
    });
  }

  const products = await prisma.product.findMany({
    where: { organizationId },
    select: { id: true, stock: true, minStock: true },
  });

  for (const product of products) {
    const existing = await prisma.branchProduct.findUnique({
      where: {
        branchId_productId: { branchId: branch.id, productId: product.id },
      },
    });
    if (!existing) {
      await prisma.branchProduct.create({
        data: {
          branchId: branch.id,
          productId: product.id,
          stock: product.stock,
          minStock: product.minStock,
        },
      });
    }
  }

  await prisma.sale.updateMany({
    where: { organizationId, branchId: null },
    data: { branchId: branch.id },
  });
  await prisma.expense.updateMany({
    where: { organizationId, branchId: null },
    data: { branchId: branch.id },
  });

  return branch;
}

export async function createBranchProductRowsForProduct(
  organizationId: string,
  productId: string,
  initialStock: number,
  initialMinStock: number,
  activeBranchId?: string
) {
  await ensureOrganizationBranches(organizationId);
  const branches = await prisma.branch.findMany({
    where: { organizationId, isActive: true },
    select: { id: true },
  });

  for (const branch of branches) {
    const stock =
      activeBranchId && branch.id === activeBranchId ? initialStock : 0;
    const minStock =
      activeBranchId && branch.id === activeBranchId ? initialMinStock : 0;
    await prisma.branchProduct.upsert({
      where: {
        branchId_productId: { branchId: branch.id, productId },
      },
      create: {
        branchId: branch.id,
        productId,
        stock,
        minStock,
      },
      update: {},
    });
  }
}

export async function syncProductStockFromBranches(productId: string) {
  const agg = await prisma.branchProduct.aggregate({
    where: { productId },
    _sum: { stock: true },
  });
  await prisma.product.update({
    where: { id: productId },
    data: { stock: Number(agg._sum.stock ?? 0) },
  });
}