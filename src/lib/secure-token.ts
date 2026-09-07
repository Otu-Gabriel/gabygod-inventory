import { createHash, randomBytes, timingSafeEqual } from "crypto";

/** High-entropy token sent to the user (email link). */
export function generateSecureToken(): string {
  return randomBytes(32).toString("hex");
}

/** Deterministic SHA-256 hash stored in the database. */
export function hashSecureToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

export function secureTokenHashesMatch(
  providedToken: string,
  storedHash: string
): boolean {
  const providedHash = hashSecureToken(providedToken);
  try {
    const a = Buffer.from(providedHash, "hex");
    const b = Buffer.from(storedHash, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Lookup value for Prisma `where` on hashed token columns. */
export function tokenLookupCandidates(token: string): string[] {
  const trimmed = token.trim();
  const hashed = hashSecureToken(trimmed);
  if (hashed === trimmed) {
    return [hashed];
  }
  return [hashed, trimmed];
}
