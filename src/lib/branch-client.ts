/** Dispatched after the active branch cookie is updated. */
export const ACTIVE_BRANCH_CHANGED_EVENT = "reneset:active-branch-changed";

export function dispatchActiveBranchChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ACTIVE_BRANCH_CHANGED_EVENT));
  }
}