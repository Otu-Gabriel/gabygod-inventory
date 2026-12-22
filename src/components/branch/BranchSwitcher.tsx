"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";

type BranchRow = {
  id: string;
  name: string;
  isDefault?: boolean;
};

export function BranchSwitcher() {
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [canViewConsolidated, setCanViewConsolidated] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/branches/active");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load branches");
      setBranches(data.branches ?? []);
      setActiveBranchId(data.activeBranchId ?? null);
      setCanViewConsolidated(Boolean(data.canViewConsolidated));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onSwitch = async (branchId: string) => {
    if (branchId === activeBranchId) return;
    try {
      setSwitching(true);
      const res = await fetch("/api/branches/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to switch branch");
      setActiveBranchId(branchId);
      toast.success("Branch switched");
      window.location.reload();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not switch branch"
      );
    } finally {
      setSwitching(false);
    }
  };

  if (loading) {
    return (
      <div className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      </div>
    );
  }

  const showSwitcher =
    branches.length > 1 || (canViewConsolidated && branches.length >= 1);

  if (!showSwitcher) {
    if (branches.length === 1 && activeBranchId !== "all") {
      return (
        <div className="hidden max-w-[140px] truncate text-xs text-muted-foreground sm:block">
          <Building2 className="mr-1 inline h-3.5 w-3.5" />
          {branches[0].name}
        </div>
      );
    }
    return null;
  }

  return (
    <Select
      value={activeBranchId ?? undefined}
      onValueChange={(v) => void onSwitch(v)}
      disabled={switching}
    >
      <SelectTrigger className="hidden h-9 w-[min(11rem,28vw)] border-border/60 bg-background text-xs sm:flex">
        <Building2 className="mr-1.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <SelectValue placeholder="Branch" />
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