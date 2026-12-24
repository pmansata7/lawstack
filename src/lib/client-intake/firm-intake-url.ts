export function firmIntakePublicPath(slug: string): string {
  return `/start/${encodeURIComponent(slug)}`;
}

export function firmIntakeAbsoluteUrl(slug: string, requestOrigin?: string): string {
  const path = firmIntakePublicPath(slug);
  if (requestOrigin) return `${requestOrigin.replace(/\/$/, "")}${path}`;
  const site =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ??
    (process.env.VERCEL_URL?.replace(/\/$/, "") ? `https://${process.env.VERCEL_URL}` : "");
  return site ? `${site}${path}` : path;
}