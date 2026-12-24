"use client";

import { useState, useEffect } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";
import { Edit, Trash2, Search, Shield, User, Plus, Eye, EyeOff, Loader2 } from "lucide-react";
import { CollapsibleFilterPanel } from "@/components/dashboard/CollapsibleFilterPanel";
import {
  TablePaginationBar,
  DEFAULT_TABLE_PAGE_SIZE,
} from "@/components/dashboard/TablePaginationBar";
import { useSession } from "next-auth/react";
import { Permission, Role } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { AddUserModal } from "./AddUserModal";
import { EditUserModal } from "./EditUserModal";
import { UserDetailsModal } from "./UserDetailsModal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTableSkeleton } from "@/components/ui/table-skeletons";
import {
  dashboardSectionCardClass,
  dashboardSectionCardTitleClass,
  dashboardTableCardHeaderClass,
  dashboardFilteredTableContentClass,
  dashboardTableFiltersClass,
  dashboardTableFilterSearchClass,
  dashboardTableFilterSelectsClass,
} from "@/lib/dashboard-card";
import { useConfirm } from "@/components/confirm/ConfirmProvider";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";

interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  permissions: Permission[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count: {
    sales: number;
  };
}

export function UsersTable() {
  const { data: session } = useSession();
  const confirm = useConfirm();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [suspending, setSuspending] = useState<Set<string>>(new Set());

  const canEdit =
    session?.user?.permissions &&
    hasPermission(session.user.permissions, Permission.MANAGE_USERS);
  const canDelete =
    session?.user?.permissions &&
    hasPermission(session.user.permissions, Permission.MANAGE_USERS);

  useEffect(() => {
    fetchUsers();
  }, [page, pageSize, search, roleFilter]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: String(pageSize),
      });
      if (search) params.append("search", search);
      if (roleFilter && roleFilter !== "all") params.append("role", roleFilter);

      const response = await fetch(`/api/users?${params}`);
      const data = await response.json();
      setUsers(data.users || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotalCount(data.pagination?.total || 0);
    } catch (error) {
      console.error("Error fetching users:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, name?: string) => {
    const ok = await confirm({
      title: "Remove user account?",
      description: name
        ? `${name} will lose access immediately. Records they created will show as "Deleted account".`
        : "This user will lose access immediately. Records they created will show as \"Deleted account\".",
      confirmLabel: "Remove user",
      variant: "destructive",
    });
    if (!ok) return;

    try {
      const response = await fetch(`/api/users/${id}`, {
        method: "DELETE",
      });

      if (response.ok) {
        toast.success("User removed");
        fetchUsers();
      } else {
        toast.error(await readApiError(response, "Failed to remove user"));
      }
    } catch {
      toast.error("Failed to remove user. Check your connection and try again.");
    }
  };

  const handleEdit = async (userId: string) => {
    try {
      const response = await fetch(`/api/users/${userId}`);
      if (response.ok) {
        const user = await response.json();
        setSelectedUser(user);
        setEditOpen(true);
      }
    } catch (error) {
      console.error("Error fetching user for edit:", error);
    }
  };

  const handleToggleActive = async (userId: string, currentActive: boolean, name: string) => {
    const action = currentActive ? "suspend" : "activate";
    const ok = await confirm({
      title: currentActive ? "Suspend user account?" : "Activate user account?",
      description: currentActive
        ? `${name} will lose access to the system immediately.`
        : `${name} will regain access to the system.`,
      confirmLabel: currentActive ? "Suspend" : "Activate",
      variant: currentActive ? "destructive" : "default",
    });
    if (!ok) return;

    setSuspending((prev) => {
      const next = new Set(prev);
      next.add(userId);
      return next;
    });
    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      if (response.ok) {
        toast.success(currentActive ? "User suspended" : "User activated");
        fetchUsers();
      } else {
        toast.error(await readApiError(response, "Failed to update user status"));
      }
    } catch {
      toast.error("Failed to update user status. Check your connection and try again.");
    } finally {
      setSuspending((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }
  };

  const handleViewDetails = async (userId: string) => {
    try {
      const response = await fetch(`/api/users/${userId}`);
      if (response.ok) {
        const user = await response.json();
        setSelectedUser(user);
        setDetailsOpen(true);
      }
    } catch (error) {
      console.error("Error fetching user details:", error);
    }
  };

  const showActionsCol = !!(canEdit || canDelete);
  const userColumnCount = showActionsCol ? 7 : 6;
  const userColumnLabels = [
    "Name",
    "Email",
    "Role",
    "Permissions",
    "Status",
    "Sales Count",
    "Created",
    ...(showActionsCol ? (["Actions"] as const) : []),
  ];

  const getRoleBadgeColor = (role: Role) => {
    switch (role) {
      case Role.ADMIN:
        return "bg-purple-500/20 text-purple-500";
      case Role.MANAGER:
        return "bg-blue-500/20 text-blue-500";
      case Role.EMPLOYEE:
        return "bg-green-500/20 text-green-500";
      default:
        return "bg-gray-500/20 text-gray-500";
    }
  };

  return (
    <>
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardTableCardHeaderClass}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-1">
              <CardTitle className={dashboardSectionCardTitleClass}>
                All Users
              </CardTitle>
              <p className="text-[0.65rem] text-muted-foreground sm:text-xs">
                Search and filter by role
              </p>
            </div>
            <Button
              onClick={() => setAddOpen(true)}
              disabled={!canEdit}
              title={!canEdit ? "You don't have permission to manage users" : ""}
              className="w-full shrink-0 sm:w-auto"
            >
              <Plus className="mr-2 h-4 w-4" />
              Add User
            </Button>
          </div>

          <CollapsibleFilterPanel
            embedded
            activeCount={
              (search ? 1 : 0) + (roleFilter && roleFilter !== "all" ? 1 : 0)
            }
          >
            <div className={dashboardTableFiltersClass}>
              <div className={dashboardTableFilterSearchClass}>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search name or email…"
                  className="h-10 pl-9"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  autoComplete="off"
                />
              </div>
              <div className={dashboardTableFilterSelectsClass}>
                <Select
                  value={roleFilter}
                  onValueChange={(value) => {
                    setRoleFilter(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-10 w-full sm:w-[11rem]">
                    <SelectValue placeholder="All Roles" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Roles</SelectItem>
                    <SelectItem value={Role.ADMIN}>Admin</SelectItem>
                    <SelectItem value={Role.MANAGER}>Manager</SelectItem>
                    <SelectItem value={Role.EMPLOYEE}>Employee</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CollapsibleFilterPanel>
        </CardHeader>
        <CardContent className={dashboardFilteredTableContentClass}>
          {loading ? (
            <DataTableSkeleton
              columnCount={userColumnCount}
              rowCount={8}
              columnLabels={userColumnLabels}
            />
          ) : (
            <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Permissions</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Sales Count</TableHead>
                <TableHead>Created</TableHead>
                {(canEdit || canDelete) && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={userColumnCount}
                    className="py-8 text-center"
                  >
                    No users found
                  </TableCell>
                </TableRow>
              ) : (
                users.map((user) => (
                  <TableRow
                  key={user.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleViewDetails(user.id)}
                >
                    <TableCell className="font-medium" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                          <User className="h-4 w-4 text-primary" />
                        </div>
                        {user.name}
                        {session?.user?.id === user.id && (
                          <span className="text-xs text-muted-foreground">(You)</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${getRoleBadgeColor(
                          user.role
                        )}`}
                      >
                        {user.role}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Shield className="h-3 w-3 text-muted-foreground" />
                        <span className="text-sm text-muted-foreground">
                          {user.permissions.length} permission
                          {user.permissions.length !== 1 ? "s" : ""}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>{user._count.sales}</TableCell>
                    <TableCell>{formatDate(user.createdAt)}</TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
                          user.isActive
                            ? "bg-green-500/20 text-green-500"
                            : "bg-amber-500/20 text-amber-500"
                        }`}
                      >
                        {user.isActive ? "Active" : "Suspended"}
                      </span>
                    </TableCell>
                    {(canEdit || canDelete) && (
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewDetails(user.id)}
                            title="View Details"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEdit(user.id)}
                              title="Edit User"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          )}
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                handleToggleActive(
                                  user.id,
                                  user.isActive,
                                  user.name
                                )
                              }
                              disabled={suspending.has(user.id)}
                              title={
                                user.isActive
                                  ? "Suspend User"
                                  : "Activate User"
                              }
                            >
                              {suspending.has(user.id) ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : user.isActive ? (
                                <EyeOff className="h-4 w-4 text-amber-500" />
                              ) : (
                                <User className="h-4 w-4 text-green-500" />
                              )}
                            </Button>
                          )}
                          {canDelete && session?.user?.id !== user.id && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDelete(user.id, user.name)}
                              title="Delete User"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <TablePaginationBar
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalCount={totalCount}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
            </>
          )}
        </CardContent>
      </Card>
      <AddUserModal
        open={addOpen}
        onOpenChange={setAddOpen}
        onUserCreated={fetchUsers}
      />
      <EditUserModal
        user={selectedUser}
        open={editOpen}
        onOpenChange={setEditOpen}
        onUserUpdated={fetchUsers}
      />
      <UserDetailsModal
        user={selectedUser}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    </>
  );
}

