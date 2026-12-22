import { signOut, type SignOutParams } from "next-auth/react";
import { clearActiveBranchCookieOnClient } from "./branch-cookie";

export async function signOutClearingBranch(params?: SignOutParams) {
  clearActiveBranchCookieOnClient();
  await signOut(params);
}