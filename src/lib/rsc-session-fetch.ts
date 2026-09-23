import { headers } from "next/headers";
import { getAppBaseUrl } from "@/lib/app-url";

export async function fetchWithSessionCookies<T>(
  path: string
): Promise<T | null> {
  try {
    const cookie = (await headers()).get("cookie") ?? "";
    const url = `${getAppBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
    const response = await fetch(url, {
      headers: {
        cookie,
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
