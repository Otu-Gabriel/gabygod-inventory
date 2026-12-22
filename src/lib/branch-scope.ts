export type BranchScope =
  | { mode: "all" }
  | { mode: "branch"; branchId: string };

export function branchScopeToActiveId(scope: BranchScope): string {
  return scope.mode === "all" ? "all" : scope.branchId;
}

export function activeIdToBranchScope(activeBranchId: string): BranchScope {
  if (activeBranchId === "all") return { mode: "all" };
  return { mode: "branch", branchId: activeBranchId };
}