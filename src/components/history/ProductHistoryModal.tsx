"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Search, X } from "lucide-react";

const AuditAction = {
  CREATE: "CREATE",
  UPDATE: "UPDATE",
  DELETE: "DELETE",
  EXPORT: "EXPORT",
  IMPORT: "IMPORT",
  STATUS_CHANGE: "STATUS_CHANGE",
} as const;

type AuditActionType = (typeof AuditAction)[keyof typeof AuditAction];

interface AuditLog {
  id: string;
  action: AuditActionType | string;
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

interface ProductHistoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productId: string;
  productName: string;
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

export function ProductHistoryModal({
  open,
  onOpenChange,
  productId,
  productName,
}: ProductHistoryModalProps) {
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
    if (!open) return;
    const loadUsers = async () => {
      try {
        const response = await fetch(
          "/api/audit-logs?includeUsers=1&page=1&limit=1"
        );
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.users)) setUsers(data.users);
      } catch {
        // ignore user list failures; filters still work without it
      }
    };
    void loadUsers();
  }, [open]);

  const fetchLogs = useCallback(async () => {
    if (!open || !productId) return;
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
    open,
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
    if (!open) {
      setSearch("");
      setAppliedSearch("");
      setActionFilter("all");
      setUserFilter("all");
      setStartDate("");
      setEndDate("");
      setPage(1);
      setLogs([]);
    }
  }, [open]);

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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[min(96vw,72rem)] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4 sm:px-6">
          <DialogTitle>Product history</DialogTitle>
          <DialogDescription>
            Activity for <span className="font-medium text-foreground">{productName}</span>
            . Filter by action, user, or date to analyse changes.
          </DialogDescription>
        </DialogHeader>

        <div className="shrink-0 space-y-3 border-b border-border bg-muted/20 px-5 py-4 sm:px-6">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
            <div className="flex gap-2 lg:col-span-2">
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

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <label className="shrink-0 text-sm font-medium">From</label>
              <Input
                type="date"
                className="h-9 w-[10.75rem]"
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
                className="h-9 w-[10.75rem]"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {loading ? (
            <DataTableSkeleton
              columnCount={5}
              rowCount={8}
              columnLabels={["Timestamp", "User", "Action", "Description", "IP"]}
            />
          ) : logs.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No history found for this product with the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>IP Address</TableHead>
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
                      <TableCell className="max-w-xl">
                        <div
                          className="text-sm"
                          title={formatAuditDescription(log, formatCurrency)}
                        >
                          {formatAuditDescription(log, formatCurrency)}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {log.ipAddress || "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-border px-5 py-3 sm:px-6">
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
      </DialogContent>
    </Dialog>
  );
}
