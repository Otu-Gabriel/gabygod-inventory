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
import { Search, Building2, Edit, Trash2, Eye, Plus } from "lucide-react";
import { CollapsibleFilterPanel } from "@/components/dashboard/CollapsibleFilterPanel";
import {
  TablePaginationBar,
  DEFAULT_TABLE_PAGE_SIZE,
} from "@/components/dashboard/TablePaginationBar";
import { useConfirm } from "@/components/confirm/ConfirmProvider";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";
import { dispatchBranchChanged } from "@/lib/branch-events";
import {
  dashboardSectionCardClass,
  dashboardSectionCardTitleClass,
  dashboardTableCardHeaderClass,
  dashboardFilteredTableContentClass,
  dashboardTableFiltersClass,
  dashboardTableFilterSearchClass,
  dashboardTableFilterSelectsClass,
} from "@/lib/dashboard-card";
import { DataTableSkeleton } from "@/components/ui/table-skeletons";

interface Branch {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  _count: {
    sales: number;
    expenses: number;
    products: number;
  };
}

export function BranchesTable() {
  const confirm = useConfirm();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const canManage = true; // Page is already gated by MANAGE_BRANCHES

  useEffect(() => {
    fetchBranches();
  }, [page, pageSize, search, statusFilter]);

  const fetchBranches = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: String(pageSize),
      });
      if (search) params.append("search", search);
      if (statusFilter && statusFilter !== "all") params.append("status", statusFilter);

      const response = await fetch(`/api/branches/list?${params}`);
      const data = await response.json();
      setBranches(data.branches || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotalCount(data.pagination?.total || 0);
    } catch (error) {
      console.error("Error fetching branches:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivate = async (id: string, name: string) => {
    const ok = await confirm({
      title: "Deactivate branch?",
      description: `${name} will be marked inactive and users will lose access to it.`,
      confirmLabel: "Deactivate",
      variant: "destructive",
    });
    if (!ok) return;

    try {
      const response = await fetch(`/api/branches/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deactivate" }),
      });

      if (response.ok) {
        toast.success("Branch deactivated");
        dispatchBranchChanged();
        fetchBranches();
      } else {
        toast.error(await readApiError(response, "Failed to deactivate branch"));
      }
    } catch {
      toast.error("Failed to deactivate branch. Check your connection.");
    }
  };

  const handleActivate = async (id: string) => {
    try {
      const response = await fetch(`/api/branches/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate" }),
      });

      if (response.ok) {
        toast.success("Branch activated");
        dispatchBranchChanged();
        await fetchBranches();
      } else {
        toast.error(await readApiError(response, "Failed to activate branch"));
      }
    } catch {
      toast.error("Failed to activate branch. Check your connection.");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    const ok = await confirm({
      title: "Delete branch?",
      description: `${name} will be permanently removed. This cannot be undone.`,
      confirmLabel: "Delete",
      variant: "destructive",
    });
    if (!ok) return;

    try {
      const response = await fetch(`/api/branches/${id}`, { method: "DELETE" });

      if (response.ok) {
        toast.success("Branch deleted");
        dispatchBranchChanged();
        fetchBranches();
      } else {
        const data = await response.json().catch(() => ({}));
        if (data.canDeactivate) {
          const shouldDeactivate = window.confirm(
            `${data.error}\n\nDeactivate this branch instead?`
          );
          if (shouldDeactivate) {
            await handleDeactivate(id, name);
          }
        } else {
          toast.error(data.error || "Failed to delete branch");
        }
      }
    } catch {
      toast.error("Failed to delete branch. Check your connection.");
    }
  };

  const handleCreate = () => {
    if (typeof window !== "undefined") {
      window.location.href = "/branches/create";
    }
  };

  const isDefaultLabel = (isDefault: boolean) =>
    isDefault ? (
      <span className="ml-2 text-xs font-normal text-muted-foreground">(Main)</span>
    ) : null;

  const statusBadge = (isActive: boolean) => (
    <span
      className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${
        isActive ? "bg-green-500/20 text-green-500" : "bg-amber-500/20 text-amber-500"
      }`}
    >
      {isActive ? "Active" : "Inactive"}
    </span>
  );

  return (
    <>
      <Card className={dashboardSectionCardClass}>
        <CardHeader className={dashboardTableCardHeaderClass}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-1">
              <CardTitle className={dashboardSectionCardTitleClass}>
                All Branches
              </CardTitle>
              <p className="text-[0.65rem] text-muted-foreground sm:text-xs">
                Manage business locations and product assignments per branch
              </p>
            </div>
            <Button
              onClick={handleCreate}
              className="w-full shrink-0 sm:w-auto"
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Branch
            </Button>
          </div>

          <CollapsibleFilterPanel
            embedded
            activeCount={
              (search ? 1 : 0) + (statusFilter && statusFilter !== "all" ? 1 : 0)
            }
          >
            <div className={dashboardTableFiltersClass}>
              <div className={dashboardTableFilterSearchClass}>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search branch name…"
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
                <label className="text-[0.65rem] font-medium text-muted-foreground whitespace-nowrap">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 text-xs border border-input bg-background rounded-md px-2 py-1 focus:ring-primary"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          </CollapsibleFilterPanel>
        </CardHeader>
        <CardContent className={dashboardFilteredTableContentClass}>
          {loading ? (
            <DataTableSkeleton
              columnCount={6}
              rowCount={8}
              columnLabels={["Name", "Location", "Status", "Products", "Sales", "Actions"]}
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Products</TableHead>
                    <TableHead>Sales</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {branches.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center">
                        No branches found
                      </TableCell>
                    </TableRow>
                  ) : (
                    branches.map((b) => (
                      <TableRow
                        key={b.id}
                        className="cursor-pointer hover:bg-muted/50 group"
                      >
                        <TableCell className="font-medium" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-2">
                            <Building2 className="h-4 w-4 text-muted-foreground" />
                            <span className="truncate">{b.name}</span>
                            {b.isDefault && (
                              <span className="ml-1 text-[0.65rem] font-normal text-muted-foreground">
                                (Main)
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm text-foreground">{b.address || "—"}</p>
                          {b.code && (
                            <p className="text-[0.65rem] text-muted-foreground">
                              {b.code}
                            </p>
                          )}
                        </TableCell>
                        <TableCell>{statusBadge(b.isActive)}</TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {b._count.products}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {b._count.sales}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                if (typeof window !== "undefined") {
                                  window.location.href = `/branches/${b.id}/view`;
                                }
                              }}
                              title="View Branch"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                if (typeof window !== "undefined") {
                                  window.location.href = `/branches/${b.id}/edit`;
                                }
                              }}
                              title="Edit Branch"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            {!b.isDefault && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    b.isActive
                                      ? handleDeactivate(b.id, b.name)
                                      : handleActivate(b.id)
                                  }
                                  title={
                                    b.isActive ? "Deactivate Branch" : "Activate Branch"
                                  }
                                >
                                  {b.isActive ? (
                                    <Trash2 className="h-4 w-4 text-amber-500" />
                                  ) : (
                                    <Building2 className="h-4 w-4 text-green-500" />
                                  )}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleDelete(b.id, b.name)}
                                  title="Delete Branch"
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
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
    </>
  );
}
