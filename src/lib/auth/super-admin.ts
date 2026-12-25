export const SUPER_ADMIN_EMAIL = "promeetmansata@gmail.com" as const;
export const SUPER_ADMIN_PATH = "/admin" as const;

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  if (typeof email !== "string") return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function isSuperAdminSession(
  session: { email?: string | null; isSuperAdmin?: boolean } | null | undefined,
): boolean {
  if (!session) return false;
  if (typeof session.isSuperAdmin === "boolean") {
    return session.isSuperAdmin && isSuperAdminEmail(session.email);
  }
  return isSuperAdminEmail(session.email);
}

export function isSuperAdminPath(pathname: string): boolean {
  return (
    pathname === SUPER_ADMIN_PATH ||
    pathname.startsWith(`${SUPER_ADMIN_PATH}/`)
  );
}

export function isLegacyAiSettingsPath(pathname: string): boolean {
  return pathname === "/settings/ai" || pathname.startsWith("/settings/ai/");
}
