/**
 * Validates URLs before server-side fetch or persistence (favicon, logo, etc.).
 * Allows HTTPS URLs on Cloudinary or same-origin relative paths from uploads.
 */

const ALLOWED_HOSTS = new Set([
  "res.cloudinary.com",
  "cloudinary.com",
]);

export function isSafeExternalAssetUrl(url: string): boolean {
  if (!url || typeof url !== "string") return false;

  const trimmed = url.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;

    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_HOSTS.has(host)) return true;
    if (host.endsWith(".cloudinary.com")) return true;

    return false;
  } catch {
    return false;
  }
}

export function assertSafeExternalAssetUrl(
  url: string,
  label = "URL"
): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (!isSafeExternalAssetUrl(trimmed)) {
    throw new Error(`${label} must be a secure HTTPS URL from an allowed host`);
  }
  return trimmed;
}
