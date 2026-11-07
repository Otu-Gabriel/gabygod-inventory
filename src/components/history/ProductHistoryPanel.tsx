"use client";

import { useCallback, useEffect, useState } from "react";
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
import {
  TablePaginationBar,
  DEFAULT_TABLE_PAGE_SIZE,
} from "@/components/dashboard/TablePaginationBar";
import { useCurrency } from "@/hooks/useCurrency";
import { formatAuditDescription } from "@/lib/audit-display";
import { CollapsibleFilterPanel } from "@/components/dashboard/CollapsibleFilterPanel";
import { Search, X } from "lucide-react";

const AuditAction = {
  CREATE: "CREATE",
  UPDATE: "UPDATE",
  DELETE: "DELETE",
  EXPORT: "EXPORT",
  IMPORT: "IMPORT",
  STATUS_CHANGE: "STATUS_CHANGE",
} as const;

interface AuditLog {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  description: string;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

function formatTimestamp(dateString: string) {
  return new Date(dateString).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function actionBadgeVariant(action: string) {
  switch (action) {
    case AuditAction.CREATE:
      return "default" as const;
    case AuditAction.UPDATE:
    case AuditAction.STATUS_CHANGE:
      return "secondary" as const;
    case AuditAction.DELETE:
      return "destructive" as const;
    default:
      return "outline" as const;
  }
}

interface ProductHistoryPanelProps {
  productId: string;
  active: boolean;
}

export function ProductHistoryPanel({
  productId,
  active,
}: ProductHistoryPanelProps) {
  const formatCurrency = useCurrency();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<
    Array<{ id: string; name: string; email: string }>
  >([]);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [userFilter, setUserFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  useEffect(() => {
    if (!active) return;
    const loadUsers = async () => {
      try {
        const response = await fetch(
          "/api/audit-logs?includeUsers=1&page=1&limit=1"
        );
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.users)) setUsers(data.users);
      } catch {
        // ignore
      }
    };
    void loadUsers();
  }, [active]);

  const fetchLogs = useCallback(async () => {
    if (!active || !productId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        entity: "PRODUCT",
        entityId: productId,
      });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      if (actionFilter !== "all") params.set("action", actionFilter);
      if (userFilter !== "all") params.set("userId", userFilter);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const response = await fetch(`/api/audit-logs?${params.toString()}`);
      if (!response.ok) {
        setLogs([]);
        return;
      }
      const data = await response.json();
      setLogs(data.auditLogs ?? []);
      setTotalPages(data.pagination?.totalPages ?? 1);
      setTotalCount(data.pagination?.total ?? 0);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [
    active,
    productId,
    page,
    pageSize,
    appliedSearch,
    actionFilter,
    userFilter,
    startDate,
    endDate,
  ]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    if (!active) {
      setSearch("");
      setAppliedSearch("");
      setActionFilter("all");
      setUserFilter("all");
      setStartDate("");
      setEndDate("");
      setPage(1);
      setLogs([]);
    }
  }, [active, productId]);

  const runSearch = () => {
    setAppliedSearch(search.trim());
    setPage(1);
  };

  const clearFilters = () => {
    setSearch("");
    setAppliedSearch("");
    setActionFilter("all");
    setUserFilter("all");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const activeFilterCount =
    (appliedSearch.trim() ? 1 : 0) +
    (actionFilter !== "all" ? 1 : 0) +
    (userFilter !== "all" ? 1 : 0) +
    (startDate ? 1 : 0) +
    (endDate ? 1 : 0);

  return (
    <div className="space-y-3">
      <CollapsibleFilterPanel
        embedded
        defaultOpen={false}
        activeCount={activeFilterCount}
        className="rounded-lg border border-border bg-muted/15 px-3 py-2.5 sm:px-4"
      >
        <div className="mt-2 space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <div className="flex gap-2 sm:col-span-2">
              <Input
                placeholder="Search descriptions…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") runSearch();
                }}
              />
              <Button
                size="icon"
                variant="secondary"
                onClick={runSearch}
                title="Search"
                className="shrink-0"
              >
                <Search className="h-4 w-4" />
              </Button>
            </div>

            <Select
              value={actionFilter}
              onValueChange={(value) => {
                setActionFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All actions</SelectItem>
                <SelectItem value={AuditAction.CREATE}>Create</SelectItem>
                <SelectItem value={AuditAction.UPDATE}>Update</SelectItem>
                <SelectItem value={AuditAction.DELETE}>Delete</SelectItem>
                <SelectItem value={AuditAction.IMPORT}>Import</SelectItem>
                <SelectItem value={AuditAction.EXPORT}>Export</SelectItem>
                <SelectItem value={AuditAction.STATUS_CHANGE}>
                  Status change
                </SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={userFilter}
              onValueChange={(value) => {
                setUserFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="User" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All users</SelectItem>
                {users.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {user.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              onClick={clearFilters}
              disabled={activeFilterCount === 0}
              className="gap-2"
            >
              <X className="h-4 w-4" />
              Clear
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </Button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="flex min-w-0 items-center gap-2">
              <label className="shrink-0 text-sm font-medium">From</label>
              <Input
                type="date"
                className="h-9 w-full min-w-0 sm:w-[10.75rem]"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <label className="shrink-0 text-sm font-medium">To</label>
              <Input
                type="date"
                className="h-9 w-full min-w-0 sm:w-[10.75rem]"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>
      </CollapsibleFilterPanel>

      {loading && logs.length === 0 ? (
        <DataTableSkeleton
          columnCount={4}
          rowCount={6}
          columnLabels={["Timestamp", "User", "Action", "Description"]}
        />
      ) : logs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-12 text-center text-sm text-muted-foreground">
          No history found for this product with the current filters.
        </div>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="space-y-2 md:hidden">
            {logs.map((log) => (
              <div
                key={log.id}
                className="rounded-lg border border-border bg-card p-3 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{log.user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {log.user.email}
                    </p>
                  </div>
                  <Badge variant={actionBadgeVariant(log.action)}>
                    {log.action}
                  </Badge>
                </div>
                <p className="mt-2 text-sm">
                  {formatAuditDescription(log, formatCurrency)}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[0.65rem] text-muted-foreground">
                  <span className="font-mono">
                    {formatTimestamp(log.createdAt)}
                  </span>
                  <span className="font-mono">{log.ipAddress || "—"}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap font-mono text-xs sm:text-sm">
                      {formatTimestamp(log.createdAt)}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{log.user.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {log.user.email}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={actionBadgeVariant(log.action)}>
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-xl text-sm">
                      {formatAuditDescription(log, formatCurrency)}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {log.ipAddress || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <TablePaginationBar
        page={page}
        totalPages={Math.max(1, totalPages)}
        pageSize={pageSize}
        totalCount={totalCount}
        disabled={loading}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </div>
  );
}
