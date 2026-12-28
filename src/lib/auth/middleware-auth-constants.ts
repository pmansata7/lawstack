/** Set by `updateSession` after a successful `getUser()`; stripped and re-set each request. */
export const MIDDLEWARE_AUTH_USER_ID_HEADER = "x-lawstack-auth-user-id";
export const MIDDLEWARE_AUTH_EMAIL_HEADER = "x-lawstack-auth-email";
export const MIDDLEWARE_AUTH_SIG_HEADER = "x-lawstack-auth-sig";

export function middlewareAuthSigningKey(): string | null {
  const key =
    process.env.LAWSTACK_MIDDLEWARE_AUTH_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim();
  return key || null;
}

export function middlewareAuthPayload(userId: string, email: string): string {
  return `${userId}\0${email}`;
}