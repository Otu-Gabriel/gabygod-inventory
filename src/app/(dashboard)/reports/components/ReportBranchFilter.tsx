"use client";

import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";

type Branch = { id: string; name: string };

export function ReportBranchFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (branchId: string) => void;
}) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [canConsolidated, setCanConsolidated] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/branches");
      const data = await res.json();
      if (res.ok) {
        setBranches(data.branches ?? []);
        setCanConsolidated(Boolean(data.canViewConsolidated));
      }
    })();
  }, []);

  if (branches.length === 0) return null;

  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:min-w-[200px]">
      <Label className="text-xs text-muted-foreground">Report scope</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-10">
          <SelectValue placeholder="Branch" />
        </SelectTrigger>
        <SelectContent>
          {canConsolidated ? (
            <SelectItem value="all">All branches (consolidated)</SelectItem>
          ) : null}
          {branches.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}