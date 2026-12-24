"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  activeIdToBranchScope,
  branchScopeToActiveId,
  type BranchScope,
} from "@/lib/branch-scope";

export type { BranchScope } from "@/lib/branch-scope";
export { branchScopeToActiveId, activeIdToBranchScope } from "@/lib/branch-scope";

export function useBranchScope(initial: {
  branchScope: BranchScope;
  activeBranchId: string;
}) {
  const [branchScope, setBranchScope] = useState<BranchScope>(initial.branchScope);
  const [activeBranchId, setActiveBranchId] = useState(initial.activeBranchId);
  const serverBaselineRef = useRef(initial.activeBranchId);
  const initialScopeKey = branchScopeToActiveId(initial.branchScope);

  useEffect(() => {
    serverBaselineRef.current = initial.activeBranchId;
    setBranchScope(initial.branchScope);
    setActiveBranchId(initial.activeBranchId);
  }, [initial.activeBranchId, initial.branchScope, initialScopeKey]);

  const hasChangedFromServerBaseline =
    activeBranchId !== serverBaselineRef.current;

  return {
    branchScope,
    activeBranchId,
    setActiveBranchId: (id: string) => {
      setActiveBranchId(id);
      setBranchScope(activeIdToBranchScope(id));
    },
    /** Scope is known from SSR props; no mount-time active-branch wait. */
    resolved: true,
    hasChangedFromServerBaseline,
  };
}
