export const EMAIL_NOT_VERIFIED_ERROR = "EMAIL_NOT_VERIFIED";

export function isEmailVerified(
  user: { emailVerifiedAt: Date | null; userKind: string } | null | undefined
): boolean {
  if (!user) return false;
  if (user.userKind === "PLATFORM_ADMIN") return true;
  return Boolean(user.emailVerifiedAt);
}
