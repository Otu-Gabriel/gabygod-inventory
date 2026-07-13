import { Permission, PlatformPermission } from "@prisma/client";

export function hasPermission(
  userPermissions: Permission[],
  requiredPermission: Permission
): boolean {
  return (
    userPermissions.includes(Permission.FULL_ACCESS) ||
    userPermissions.includes(requiredPermission)
  );
}

export function hasAnyPermission(
  userPermissions: Permission[],
  requiredPermissions: Permission[]
): boolean {
  if (userPermissions.includes(Permission.FULL_ACCESS)) {
    return true;
  }
  return requiredPermissions.some((perm) => userPermissions.includes(perm));
}

export function hasPlatformPermission(
  perms: PlatformPermission[],
  required: PlatformPermission
): boolean {
  return (
    perms.includes(PlatformPermission.FULL_PLATFORM_ACCESS) ||
    perms.includes(required)
  );
}
