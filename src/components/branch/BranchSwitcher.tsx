"use client";

import { useCallback } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Building2 } from "lucide-react";
import { toast } from "sonner";
import { useBranch } from "@/components/branch/BranchProvider";

type BranchRow = {
  id: string;
  name: string;
  isDefault?: boolean;
};

export function BranchSwitcher() {
  const { branches, activeBranchId, canViewConsolidated, switchBranch } =
    useBranch();

  const onSwitch = useCallback(
    async (branchId: string) => {
      if (branchId === activeBranchId) return;
      try {
        await switchBranch(branchId);
        toast.success("Branch switched");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not switch branch"
        );
      }
    },
    [activeBranchId, switchBranch]
  );

  const activeLabel =
    activeBranchId === "all"
      ? "All branches (consolidated)"
      : (branches.find((b) => b.id === activeBranchId)?.name ?? "Branch");

  const showSwitcher =
    branches.length > 1 || (canViewConsolidated && branches.length >= 1);

  if (!showSwitcher) {
    if (branches.length === 1 && activeBranchId !== "all") {
      return (
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground sm:block sm:h-auto sm:w-auto sm:max-w-[140px] sm:truncate sm:text-xs"
          title={branches[0].name}
          aria-label={`Branch: ${branches[0].name}`}
        >
          <Building2 className="h-5 w-5 sm:mr-1 sm:inline sm:h-3.5 sm:w-3.5" />
          <span className="hidden truncate sm:inline">{branches[0].name}</span>
        </div>
      );
    }
    return null;
  }

  return (
    <Select
      value={activeBranchId ?? undefined}
      onValueChange={onSwitch}
    >
      <SelectTrigger
        aria-label={`Switch branch. Current: ${activeLabel}`}
        className="flex h-11 w-11 shrink-0 justify-center gap-0 border-border/60 bg-background px-0 text-xs max-sm:[&>svg:last-child]:hidden sm:h-9 sm:w-[min(11rem,28vw)] sm:justify-between sm:gap-2 sm:px-3"
      >
        <span className="flex min-w-0 items-center sm:min-w-0 sm:flex-1">
          <Building2 className="h-5 w-5 shrink-0 text-muted-foreground sm:mr-1.5 sm:h-3.5 sm:w-3.5" />
          <SelectValue placeholder="Branch" className="sr-only sm:not-sr-only sm:line-clamp-1" />
        </span>
      </SelectTrigger>
      <SelectContent>
        {canViewConsolidated ? (
          <SelectItem value="all">All branches (consolidated)</SelectItem>
        ) : null}
        {branches.map((b) => (
          <SelectItem key={b.id} value={b.id}>
            {b.name}
            {b.isDefault ? " (default)" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
