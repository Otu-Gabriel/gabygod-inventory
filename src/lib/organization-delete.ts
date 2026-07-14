import { prisma } from "./prisma";

const PROTECTED_ORGANIZATION_SLUGS = new Set(["default-organization"]);

export class OrganizationDeleteError extends Error {
  constructor(
    message: string,
    public status: number = 400
  ) {
    super(message);
    this.name = "OrganizationDeleteError";
  }
}

export async function deleteOrganizationById(organizationId: string) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      _count: {
        select: { users: true, products: true, sales: true },
      },
    },
  });

  if (!organization) {
    throw new OrganizationDeleteError("Organization not found", 404);
  }

  if (PROTECTED_ORGANIZATION_SLUGS.has(organization.slug)) {
    throw new OrganizationDeleteError(
      "This organization is protected and cannot be deleted",
      403
    );
  }

  await prisma.$transaction(async (tx) => {
    const users = await tx.user.findMany({
      where: { organizationId },
      select: { id: true },
    });
    const userIds = users.map((user) => user.id);

    if (userIds.length > 0) {
      await tx.auditLog.deleteMany({
        where: {
          OR: [{ organizationId }, { userId: { in: userIds } }],
        },
      });

      await tx.organizationSettings.updateMany({
        where: { organizationId, updatedById: { in: userIds } },
        data: { updatedById: null },
      });
    }

    await tx.organization.delete({ where: { id: organizationId } });
  });

  return organization;
}
