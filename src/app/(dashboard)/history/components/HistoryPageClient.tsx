"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { DataTableSkeleton } from "@/components/ui/table-skeletons";
import { Search, X } from "lucide-react";
import { CollapsibleFilterPanel } from "@/components/dashboard/CollapsibleFilterPanel";
import {
  TablePaginationBar,
  DEFAULT_TABLE_PAGE_SIZE,
} from "@/components/dashboard/TablePaginationBar";
import {
  dashboardSectionCardClass,
  dashboardSectionCardHeaderClass,
  dashboardSectionCardTitleClass,
  dashboardSectionTableContentClass,
  dashboardFilteredTableContentClass,
} from "@/lib/dashboard-card";
import { useCurrency } from "@/hooks/useCurrency";
import { formatAuditDescription } from "@/lib/audit-display";
import { appendActiveBranchId } from "@/lib/branch-fetch-params";
import { useActiveBranchChangedRefetch } from "@/hooks/useActiveBranchChangedRefetch";
import { useBranchScope } from "@/hooks/useBranchScope";
import type { BranchScope } from "@/lib/branch-scope";

const AUDIT_LOG_COLUMN_LABELS = [
  "Timestamp",
  "User",
  "Action",
  "Entity",
  "Description",
  "IP Address",
];

// Define enum values as constants for client-side use
const AuditAction = {
  CREATE: "CREATE",
  UPDATE: "UPDATE",
  DELETE: "DELETE",
  LOGIN: "LOGIN",
  LOGOUT: "LOGOUT",
  VIEW: "VIEW",
  EXPORT: "EXPORT",
  IMPORT: "IMPORT",
  PASSWORD_CHANGE: "PASSWORD_CHANGE",
  PERMISSION_CHANGE: "PERMISSION_CHANGE",
  STATUS_CHANGE: "STATUS_CHANGE",
} as const;

const AuditEntity = {
  PRODUCT: "PRODUCT",
  SALE: "SALE",
  EMPLOYEE: "EMPLOYEE",
  USER: "USER",
  CATEGORY: "CATEGORY",
  BRAND: "BRAND",
  INSTALLMENT: "INSTALLMENT",
  INSTALLMENT_PAYMENT: "INSTALLMENT_PAYMENT",
  PROFILE: "PROFILE",
  SETTINGS: "SETTINGS",
  SYSTEM: "SYSTEM",
  CUSTOMER: "CUSTOMER",
  EXPENSE: "EXPENSE",
} as const;

type AuditActionType = typeof AuditAction[keyof typeof AuditAction];
type AuditEntityType = typeof AuditEntity[keyof typeof AuditEntity];

interface AuditLog {
  id: string;
  action: AuditActionType;
  entity: AuditEntityType;
  entityId: string | null;
  description: string;
  details: any;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function HistoryPageClient({
  branchScope,
  initialActiveBranchId = "",
}: {
  branchScope?: BranchScope;
  initialActiveBranchId?: string;
}) {
  const formatCurrency = useCurrency();
  const resolvedBranchScope = useMemo(
    () =>
      branchScope ?? {
        mode: "branch" as const,
        branchId: initialActiveBranchId,
      },
    [branchScope, initialActiveBranchId]
  );
  const scope = useBranchScope({
    branchScope: resolvedBranchScope,
    activeBranchId: initialActiveBranchId,
  });
  const branchId = scope.activeBranchId;

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const isFirstFetch = useRef(true);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });

  // Filters
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [entityFilter, setEntityFilter] = useState<string>("all");
  const [userFilter, setUserFilter] = useState<string>("all");
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string }>>(
    []
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    const loadUsers = async () => {
      try {
        const params = new URLSearchParams({
          includeUsers: "1",
          page: "1",
          limit: "1",
        });
        appendActiveBranchId(params, branchId);
        const response = await fetch(`/api/audit-logs?${params.toString()}`);
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.users)) {
          setUsers(data.users);
        }
      } catch (error) {
        console.error("Error fetching history users:", error);
      }
    };
    if (!branchId) return;
    void loadUsers();
  }, [branchId]);

  const fetchAuditLogs = useCallback(
    async (options?: { useCookieOnly?: boolean }) => {
      if (!branchId) return;
      if (isFirstFetch.current) {
        setLoading(true);
      }
      try {
        const params = new URLSearchParams({
          page: pagination.page.toString(),
          limit: pagination.limit.toString(),
        });

        if (appliedSearch) params.append("search", appliedSearch);
        if (actionFilter !== "all") params.append("action", actionFilter);
        if (entityFilter !== "all") params.append("entity", entityFilter);
        if (userFilter !== "all") params.append("userId", userFilter);
        if (startDate) params.append("startDate", startDate);
        if (endDate) params.append("endDate", endDate);

        appendActiveBranchId(params, branchId, options);

        const response = await fetch(`/api/audit-logs?${params.toString()}`);
        if (response.ok) {
          const data = await response.json();
          setAuditLogs(data.auditLogs);
          setPagination(data.pagination);
        }
      } catch (error) {
        console.error("Error fetching audit logs:", error);
      } finally {
        setLoading(false);
        isFirstFetch.current = false;
      }
    },
    [
      branchId,
      pagination.page,
      pagination.limit,
      appliedSearch,
      actionFilter,
      entityFilter,
      userFilter,
      startDate,
      endDate,
    ]
  );

  useEffect(() => {
    if (!branchId) return;
    void fetchAuditLogs();
  }, [branchId, fetchAuditLogs]);

  useActiveBranchChangedRefetch(fetchAuditLogs);

  const handleSearch = () => {
    setAppliedSearch(search);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const clearFilters = () => {
    setSearch("");
    setAppliedSearch("");
    setActionFilter("all");
    setEntityFilter("all");
    setUserFilter("all");
    setStartDate("");
    setEndDate("");
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const getActionBadgeVariant = (action: AuditActionType) => {
    switch (action) {
      case AuditAction.CREATE:
        return "default";
      case AuditAction.UPDATE:
        return "secondary";
      case AuditAction.DELETE:
        return "destructive";
      case AuditAction.LOGIN:
      case AuditAction.LOGOUT:
        return "outline";
      default:
        return "outline";
    }
  };

  const getEntityBadgeColor = (entity: AuditEntityType) => {
    const colors: Record<string, string> = {
      [AuditEntity.PRODUCT]: "bg-blue-500/10 text-blue-500",
      [AuditEntity.SALE]: "bg-green-500/10 text-green-500",
      [AuditEntity.EMPLOYEE]: "bg-purple-500/10 text-purple-500",
      [AuditEntity.USER]: "bg-orange-500/10 text-orange-500",
      [AuditEntity.CATEGORY]: "bg-cyan-500/10 text-cyan-500",
      [AuditEntity.BRAND]: "bg-pink-500/10 text-pink-500",
      [AuditEntity.INSTALLMENT]: "bg-yellow-500/10 text-yellow-500",
      [AuditEntity.INSTALLMENT_PAYMENT]: "bg-indigo-500/10 text-indigo-500",
      [AuditEntity.PROFILE]: "bg-teal-500/10 text-teal-500",
      [AuditEntity.SETTINGS]: "bg-gray-500/10 text-gray-500",
      [AuditEntity.SYSTEM]: "bg-red-500/10 text-red-500",
      [AuditEntity.CUSTOMER]: "bg-lime-500/10 text-lime-600",
      [AuditEntity.EXPENSE]: "bg-amber-500/10 text-amber-600",
    };
    return colors[entity] || "bg-gray-500/10 text-gray-500";
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          Activity History
        </h1>
        <p className="text-muted-foreground">
          Comprehensive audit log of all system activities
        </p>
      </div>

      {scope.branchScope.mode === "all" ? (
        <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
          <strong className="font-medium text-foreground">Consolidated view</strong>
          {" — "}
          Activity includes all branches. Older entries without a branch tag appear here
          only.
        </p>
      ) : null}

      <Card className={dashboardSectionCardClass}>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <CollapsibleFilterPanel
            embedded
            activeCount={
              (search ? 1 : 0) +
              (actionFilter !== "all" ? 1 : 0) +
              (entityFilter !== "all" ? 1 : 0) +
              (userFilter !== "all" ? 1 : 0) +
              (startDate ? 1 : 0) +
              (endDate ? 1 : 0)
            }
          >
          <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2">
              <div className="flex gap-2">
                <Input
                  placeholder="Search descriptions or IDs..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                />
                <Button onClick={handleSearch} size="icon">
                  <Search className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <Select
              value={userFilter}
              onValueChange={(value) => {
                setUserFilter(value);
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="User" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All users</SelectItem>
                {users.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {user.name} ({user.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                <SelectItem value={AuditAction.CREATE}>Create</SelectItem>
                <SelectItem value={AuditAction.UPDATE}>Update</SelectItem>
                <SelectItem value={AuditAction.DELETE}>Delete</SelectItem>
                <SelectItem value={AuditAction.LOGIN}>Login</SelectItem>
                <SelectItem value={AuditAction.LOGOUT}>Logout</SelectItem>
                <SelectItem value={AuditAction.EXPORT}>Export</SelectItem>
                <SelectItem value={AuditAction.PASSWORD_CHANGE}>Password Change</SelectItem>
                <SelectItem value={AuditAction.PERMISSION_CHANGE}>Permission Change</SelectItem>
              </SelectContent>
            </Select>

            <Select value={entityFilter} onValueChange={setEntityFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Entity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Entities</SelectItem>
                <SelectItem value={AuditEntity.PRODUCT}>Product</SelectItem>
                <SelectItem value={AuditEntity.SALE}>Sale</SelectItem>
                <SelectItem value={AuditEntity.EMPLOYEE}>Employee</SelectItem>
                <SelectItem value={AuditEntity.USER}>User</SelectItem>
                <SelectItem value={AuditEntity.CATEGORY}>Category</SelectItem>
                <SelectItem value={AuditEntity.BRAND}>Brand</SelectItem>
                <SelectItem value={AuditEntity.INSTALLMENT}>Installment</SelectItem>
                <SelectItem value={AuditEntity.INSTALLMENT_PAYMENT}>Payment</SelectItem>
                <SelectItem value={AuditEntity.PROFILE}>Profile</SelectItem>
                <SelectItem value={AuditEntity.SETTINGS}>Settings</SelectItem>
                <SelectItem value={AuditEntity.SYSTEM}>System</SelectItem>
                <SelectItem value={AuditEntity.CUSTOMER}>Customer</SelectItem>
                <SelectItem value={AuditEntity.EXPENSE}>Expense</SelectItem>
              </SelectContent>
            </Select>

            <Button onClick={clearFilters} variant="outline" size="icon" title="Clear filters">
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <label className="shrink-0 text-sm font-medium">From</label>
              <Input
                type="date"
                className="h-9 w-[10.75rem]"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <label className="shrink-0 text-sm font-medium">To</label>
              <Input
                type="date"
                className="h-9 w-[10.75rem]"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
          </div>
          </CollapsibleFilterPanel>
        </CardContent>
      </Card>

      {/* Audit Logs Table */}
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardSectionCardHeaderClass}>
          <CardTitle className={dashboardSectionCardTitleClass}>
            Activity log
          </CardTitle>
        </CardHeader>
        <CardContent className={dashboardFilteredTableContentClass}>
          {loading ? (
            <DataTableSkeleton
              columnCount={6}
              rowCount={10}
              columnLabels={AUDIT_LOG_COLUMN_LABELS}
            />
          ) : auditLogs.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              No audit logs found
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Entity</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>IP Address</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-mono text-sm">
                        {formatDate(log.createdAt)}
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{log.user.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {log.user.email}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getActionBadgeVariant(log.action)}>
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className={getEntityBadgeColor(log.entity)}>
                          {log.entity}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-md">
                        <div
                          className="truncate"
                          title={formatAuditDescription(log, formatCurrency)}
                        >
                          {formatAuditDescription(log, formatCurrency)}
                        </div>
                        {log.entityId && (
                          <div className="text-xs text-muted-foreground mt-1">
                            ID: {log.entityId}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.ipAddress || "N/A"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

              {/* Pagination */}
              <TablePaginationBar
                page={pagination.page}
                totalPages={Math.max(1, pagination.totalPages)}
                pageSize={pagination.limit}
                totalCount={pagination.total}
                disabled={loading}
                onPageChange={(nextPage) =>
                  setPagination((prev) => ({ ...prev, page: nextPage }))
                }
                onPageSizeChange={(size) =>
                  setPagination((prev) => ({ ...prev, page: 1, limit: size }))
                }
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

