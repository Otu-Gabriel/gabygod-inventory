export const BRANCH_CHANGED_EVENT = "reneset:branch-changed";

export function dispatchBranchChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(BRANCH_CHANGED_EVENT));
  }
}
