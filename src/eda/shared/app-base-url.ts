/**
 * Helpers for normalizing and joining VITAL public app base URLs while
 * allowing optional path prefixes (e.g., https://bgh-one.life/vital).
 */

export function normalizeVitalAppBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  const parsed = new URL(trimmed);
  const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !(parsed.protocol === "https:" || (parsed.protocol === "http:" && local))
  ) {
    throw new Error("APP_BASE_URL_INVALID");
  }
  const schemeEnd = trimmed.indexOf("://");
  const authorityEnd = schemeEnd === -1 ? -1 : trimmed.indexOf("/", schemeEnd + 3);
  const rawPath = authorityEnd === -1 ? "" : trimmed.slice(authorityEnd);
  if (
    rawPath.includes("\\") ||
    /%2e/i.test(rawPath) ||
    rawPath.split("/").some((segment) => segment === "." || segment === "..")
  ) {
    throw new Error("APP_BASE_URL_INVALID");
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  if (cleanPath && !/^\/[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*$/.test(cleanPath)) {
    throw new Error("APP_BASE_URL_INVALID");
  }
  return `${parsed.origin}${cleanPath}`;
}

export function joinVitalAppUrl(baseUrl: string, relativePath: string): string {
  const normalizedBase = normalizeVitalAppBaseUrl(baseUrl);
  const normalizedPath = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  return `${normalizedBase}${normalizedPath}`;
}
