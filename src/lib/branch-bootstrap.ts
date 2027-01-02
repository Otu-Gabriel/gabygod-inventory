import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export const DEFAULT_BRANCH_NAME = "Main";

async function activateAsDefaultBranch(organizationId: string, branchId: string) {
  await prisma.branch.updateMany({
    where: { organizationId, isDefault: true, id: { not: branchId } },
    data: { isDefault: false },
  });
  return prisma.branch.update({
    where: { id: branchId },
    data: { isActive: true, isDefault: true },
  });
}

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
    // A deactivated row still occupies the unique (organization, name) slot.
    // Bring that branch back instead of inserting a second "Main".
    const dormant = await prisma.branch.findFirst({
      where: { organizationId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });

    if (dormant) {
      branch = await activateAsDefaultBranch(organizationId, dormant.id);
    } else {
      try {
        branch = await prisma.branch.create({
          data: {
            organizationId,
            name: DEFAULT_BRANCH_NAME,
            isDefault: true,
            isActive: true,
          },
        });
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== "P2002"
        ) {
          throw error;
        }
        const raced = await prisma.branch.findFirst({
          where: { organizationId },
          orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        });
        if (!raced) throw error;
        branch = raced.isActive && raced.isDefault
          ? raced
          : await activateAsDefaultBranch(organizationId, raced.id);
      }
    }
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

  await backfillMissingBranchProductRows(organizationId);

  return branch;
}

/** Creates BranchProduct rows at zero stock for every missing branch × product pair. */
export async function backfillMissingBranchProductRows(organizationId: string) {
  const [branches, products] = await Promise.all([
    prisma.branch.findMany({
      where: { organizationId, isActive: true },
      select: { id: true },
    }),
    prisma.product.findMany({
      where: { organizationId },
      select: { id: true },
    }),
  ]);

  if (branches.length === 0 || products.length === 0) return;

  const existing = await prisma.branchProduct.findMany({
    where: {
      branchId: { in: branches.map((b) => b.id) },
      productId: { in: products.map((p) => p.id) },
    },
    select: { branchId: true, productId: true },
  });
  const existingKeys = new Set(
    existing.map((row) => `${row.branchId}:${row.productId}`)
  );

  const toCreate: Array<{
    branchId: string;
    productId: string;
    stock: number;
    minStock: number;
  }> = [];

  for (const branch of branches) {
    for (const product of products) {
      const key = `${branch.id}:${product.id}`;
      if (existingKeys.has(key)) continue;
      toCreate.push({
        branchId: branch.id,
        productId: product.id,
        stock: 0,
        minStock: 0,
      });
    }
  }

  if (toCreate.length > 0) {
    await prisma.branchProduct.createMany({
      data: toCreate,
      skipDuplicates: true,
    });
  }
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