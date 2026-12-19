"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { readApiError } from "@/lib/api-errors";
import {
  dashboardSectionCardClass,
  dashboardSectionCardTitleClass,
} from "@/lib/dashboard-card";

type Branch = {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  isDefault: boolean;
  isActive: boolean;
};

export function BranchesSettings() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");

  const load = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/branches");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load branches");
      setBranches(data.branches ?? []);
      setCanManage(Boolean(data.canManageBranches));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load branches");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), address: address.trim() || null }),
      });
      if (!res.ok) {
        toast.error(await readApiError(res, "Failed to create branch"));
        return;
      }
      toast.success("Branch created");
      setName("");
      setAddress("");
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className={dashboardSectionCardClass}>
      <CardHeader>
        <CardTitle className={dashboardSectionCardTitleClass}>Branches</CardTitle>
        <p className="text-sm text-muted-foreground">
          Each branch has its own stock and optional prices. Catalog (SKU, name)
          is shared across the business.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading branches…
          </div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {branches.map((b) => (
              <li
                key={b.id}
                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">
                    {b.name}
                    {b.isDefault ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        Default
                      </span>
                    ) : null}
                  </p>
                  {b.address ? (
                    <p className="text-xs text-muted-foreground">{b.address}</p>
                  ) : null}
                </div>
                {!b.isActive ? (
                  <span className="text-xs text-amber-600">Inactive</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {canManage ? (
          <form onSubmit={handleCreate} className="space-y-3 rounded-lg border p-4">
            <p className="text-sm font-medium">Add branch</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="branch-name">Name</Label>
                <Input
                  id="branch-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Accra Main"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-address">Address (optional)</Label>
                <Input
                  id="branch-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, city"
                />
              </div>
            </div>
            <Button type="submit" disabled={saving} className="gap-2">
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Create branch
            </Button>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}