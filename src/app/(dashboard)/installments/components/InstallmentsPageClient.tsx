"use client";

import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InstallmentsTable } from "./InstallmentsTable";
import {
  InstallmentStatisticsCards,
  type InstallmentStatisticsCardsRef,
} from "./InstallmentStatisticsCards";
import { Search, X } from "lucide-react";
import { CollapsibleFilterPanel } from "@/components/dashboard/CollapsibleFilterPanel";
import { ReportBranchFilter } from "@/app/(dashboard)/reports/components/ReportBranchFilter";

export function InstallmentsPageClient({
  initialPlans,
}: {
  initialPlans?: {
    plans: unknown[];
    pagination?: {
      total?: number;
      totalPages?: number;
    };
  } | null;
} = {}) {
  const statisticsCardsRef = useRef<InstallmentStatisticsCardsRef>(null);
  const [scopeBranchId, setScopeBranchId] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [filters, setFilters] = useState({
    search: "",
    status: "",
  });

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/branches/active");
      const data = await res.json();
      if (res.ok && data.activeBranchId) {
        setScopeBranchId(data.activeBranchId);
      }
    })();
  }, []);

  useEffect(() => {
    setFilters({
      search,
      status: status === "all" ? "" : status,
    });
  }, [search, status]);

  const clearFilters = () => {
    setSearch("");
    setStatus("all");
  };

  const hasActiveFilters = search || (status && status !== "all");
  const activeFilterCount =
    (search ? 1 : 0) + (status && status !== "all" ? 1 : 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          Installment Plans
        </h1>
        <p className="text-muted-foreground">
          Manage customer installment payments and schedules
        </p>
      </div>

      <InstallmentStatisticsCards
        ref={statisticsCardsRef}
        branchId={scopeBranchId}
      />

      <CollapsibleFilterPanel activeCount={activeFilterCount}>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:flex-wrap">
            {scopeBranchId ? (
              <ReportBranchFilter
                value={scopeBranchId}
                onChange={setScopeBranchId}
              />
            ) : null}
            <div className="relative flex-1 max-w-md w-full">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search by customer name or sale number..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-full md:w-[180px]">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
                <SelectItem value="defaulted">Defaulted</SelectItem>
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="icon"
                onClick={clearFilters}
                title="Clear filters"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
      </CollapsibleFilterPanel>

      <InstallmentsTable
        filters={filters}
        branchId={scopeBranchId}
        consolidatedView={scopeBranchId === "all"}
        onDataChanged={() => statisticsCardsRef.current?.refresh()}
        initialData={initialPlans as never}
      />
    </div>
  );
}

