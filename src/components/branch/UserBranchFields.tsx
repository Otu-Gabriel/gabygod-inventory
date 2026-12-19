"use client";

import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Role } from "@prisma/client";

type Branch = { id: string; name: string };

export function UserBranchFields({
  role,
  value,
  onChange,
}: {
  role: Role;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const [branches, setBranches] = useState<Branch[]>([]);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/branches");
      const data = await res.json();
      if (res.ok) setBranches(data.branches ?? []);
    })();
  }, []);

  if (role === Role.ADMIN) {
    return (
      <p className="text-xs text-muted-foreground">
        Admins can access all branches and switch between them.
      </p>
    );
  }

  if (branches.length === 0) return null;

  return (
    <div className="space-y-2">
      <Label>Branch access</Label>
      <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
        {branches.map((branch) => {
          const checked = value.includes(branch.id);
          return (
            <label
              key={branch.id}
              className="flex cursor-pointer items-center gap-2 text-sm"
            >
              <Checkbox
                checked={checked}
                onCheckedChange={(next) => {
                  if (next) {
                    onChange([...value, branch.id]);
                  } else {
                    onChange(value.filter((id) => id !== branch.id));
                  }
                }}
              />
              {branch.name}
            </label>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        User can switch only between selected branches.
      </p>
    </div>
  );
}