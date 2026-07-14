import { prisma } from "@/lib/prisma";

export async function getDismissedNotificationKeys(
  userId: string
): Promise<Set<string>> {
  const rows = await prisma.notificationDismissal.findMany({
    where: { userId },
    select: { notificationKey: true },
  });
  return new Set(rows.map((r) => r.notificationKey));
}

export async function dismissNotifications(
  userId: string,
  keys: string[]
): Promise<void> {
  const unique = Array.from(new Set(keys.filter(Boolean)));
  if (unique.length === 0) return;

  await prisma.$transaction(
    unique.map((notificationKey) =>
      prisma.notificationDismissal.upsert({
        where: {
          userId_notificationKey: { userId, notificationKey },
        },
        create: { userId, notificationKey },
        update: { dismissedAt: new Date() },
      })
    )
  );
}

export async function clearDismissedNotifications(userId: string): Promise<void> {
  await prisma.notificationDismissal.deleteMany({ where: { userId } });
}
