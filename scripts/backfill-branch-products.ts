/**
 * One-time (or repeatable) backfill: default branch rows from catalog via ensureOrganizationBranches,
 * zero-stock rows for all other missing branch × product pairs, then sync catalog Product.stock totals.
 *
 * Run: npm run db:backfill-branch-products
 */
import { PrismaClient } from "@prisma/client";
import {
  backfillMissingBranchProductRows,
  ensureOrganizationBranches,
  syncProductStockFromBranches,
} from "../src/lib/branch-bootstrap";

const prisma = new PrismaClient();

async function main() {
  const organizations = await prisma.organization.findMany({
    select: { id: true, name: true },
  });

  for (const org of organizations) {
    console.log(`Backfilling branch products: ${org.name ?? org.id}`);
    await ensureOrganizationBranches(org.id);
    await backfillMissingBranchProductRows(org.id);

    const products = await prisma.product.findMany({
      where: { organizationId: org.id },
      select: { id: true },
    });
    for (const { id } of products) {
      await syncProductStockFromBranches(id);
    }
  }

  console.log("Done.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());