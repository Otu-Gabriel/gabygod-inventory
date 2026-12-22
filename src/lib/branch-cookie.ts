import { ACTIVE_BRANCH_COOKIE } from "./branch";

export const ACTIVE_BRANCH_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function getActiveBranchCookieOptions() {
  return {
    httpOnly: false as const,
    sameSite: "lax" as const,
    path: "/",
    maxAge: ACTIVE_BRANCH_COOKIE_MAX_AGE,
  };
}

/** Client-only: remove active branch selection (e.g. logout). */
export function clearActiveBranchCookieOnClient() {
  if (typeof document === "undefined") return;
  document.cookie = `${ACTIVE_BRANCH_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

export async function setActiveBranchCookieOnServer(branchId: string) {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  store.set(ACTIVE_BRANCH_COOKIE, branchId, getActiveBranchCookieOptions());
}

export async function clearActiveBranchCookieOnServer() {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  store.delete(ACTIVE_BRANCH_COOKIE);
}