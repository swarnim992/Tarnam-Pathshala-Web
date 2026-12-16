/** Optional public site URL for share links (NEXT_PUBLIC_SITE_URL, no trailing slash). Empty when unset: callers fall back to the request origin. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
}
