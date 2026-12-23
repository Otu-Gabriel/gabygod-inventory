"use client";

import { useEffect } from "react";
import { ACTIVE_BRANCH_CHANGED_EVENT } from "@/lib/branch-client";

/** Refetch using cookie scope only (avoids stale branchId right after navbar POST). */
export function useActiveBranchChangedRefetch(
  refetch: (options: { useCookieOnly: true }) => void
) {
  useEffect(() => {
    const onBranchChanged = () => refetch({ useCookieOnly: true });
    window.addEventListener(ACTIVE_BRANCH_CHANGED_EVENT, onBranchChanged);
    return () => {
      window.removeEventListener(ACTIVE_BRANCH_CHANGED_EVENT, onBranchChanged);
    };
  }, [refetch]);
}