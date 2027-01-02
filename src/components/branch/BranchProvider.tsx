"use client";

import { createContext, useContext, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { switchBranch } from "@/app/(dashboard)/actions/switch-branch";
import { BRANCH_CHANGED_EVENT } from "@/lib/branch-events";
import { dispatchActiveBranchChanged } from "@/lib/branch-client";

type BranchRow = {
  id: string;
  name: string;
  isDefault?: boolean;
};

type BranchContextType = {
  branches: BranchRow[];
  activeBranchId: string | null | "all";
  canViewConsolidated: boolean;
  switchBranch: (branchId: string) => Promise<void>;
};

const BranchContext = createContext<BranchContextType | null>(null);

export function BranchProvider({
  children,
  branches,
  activeBranchId,
  canViewConsolidated,
}: {
  children: React.ReactNode;
  branches: BranchRow[];
  activeBranchId: string | null | "all";
  canViewConsolidated: boolean;
}) {
  const router = useRouter();

  useEffect(() => {
    const onBranchChanged = () => {
      void router.refresh();
    };
    window.addEventListener(BRANCH_CHANGED_EVENT, onBranchChanged);
    return () => {
      window.removeEventListener(BRANCH_CHANGED_EVENT, onBranchChanged);
    };
  }, [router]);

  const handleSwitchBranch = useCallback(
    async (branchId: string) => {
      if (branchId === activeBranchId) return;
      try {
        const result = await switchBranch(branchId);
        if (!result.success) {
          throw new Error("Failed to switch branch");
        }
        dispatchActiveBranchChanged();
        toast.success("Branch switched");
        router.refresh();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not switch branch"
        );
      }
    },
    [activeBranchId, router]
  );

  return (
    <BranchContext.Provider value={{
      branches,
      activeBranchId,
      canViewConsolidated,
      switchBranch: handleSwitchBranch,
    }}>
      {children}
    </BranchContext.Provider>
  );
}

export function useBranch() {
  const ctx = useContext(BranchContext);
  if (!ctx) {
    throw new Error("useBranch must be used within BranchProvider");
  }
  return ctx;
}
