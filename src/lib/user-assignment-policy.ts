import { Permission, Role } from "@prisma/client";
import { allGroupedPermissions } from "@/lib/permission-groups";
import { hasPermission } from "@/lib/permissions";

const ASSIGNABLE_ROLES: Role[] = [Role.ADMIN, Role.MANAGER, Role.EMPLOYEE];

const VALID_PERMISSIONS = new Set<Permission>(allGroupedPermissions);

export interface UserAssignmentInput {
  role?: Role;
  permissions?: Permission[];
}

export interface UserAssignmentActor {
  role: Role;
  permissions: Permission[];
}

export function validateUserAssignment(
  actor: UserAssignmentActor,
  input: UserAssignmentInput
): { ok: true; role: Role; permissions: Permission[] } | { ok: false; error: string } {
  const role = input.role ?? Role.EMPLOYEE;

  if (!ASSIGNABLE_ROLES.includes(role)) {
    return { ok: false, error: "Invalid role" };
  }

  const rawPermissions = input.permissions ?? [];
  if (!Array.isArray(rawPermissions)) {
    return { ok: false, error: "Permissions must be an array" };
  }

  const permissions = Array.from(new Set(rawPermissions)) as Permission[];

  for (const perm of permissions) {
    if (!VALID_PERMISSIONS.has(perm)) {
      return { ok: false, error: `Invalid permission: ${perm}` };
    }
  }

  const actorIsFullAccess = hasPermission(actor.permissions, Permission.FULL_ACCESS);
  const actorIsAdmin = actor.role === Role.ADMIN || actorIsFullAccess;

  if (role === Role.ADMIN && !actorIsAdmin) {
    return { ok: false, error: "Only organization admins can assign the admin role" };
  }

  if (
    permissions.includes(Permission.FULL_ACCESS) &&
    !actorIsFullAccess
  ) {
    return {
      ok: false,
      error: "Only users with full access can grant full access",
    };
  }

  if (!actorIsFullAccess) {
    const actorPermSet = new Set(actor.permissions);
    for (const perm of permissions) {
      if (perm === Permission.FULL_ACCESS) continue;
      if (!actorPermSet.has(perm)) {
        return {
          ok: false,
          error: "You cannot grant permissions you do not have",
        };
      }
    }
  }

  return { ok: true, role, permissions };
}
