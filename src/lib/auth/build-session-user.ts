import { isSuperAdminEmail } from "@/lib/auth/super-admin";
import {
  isOrgAdminRole,
  resolveAccessTier,
} from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

const SESSION_USER_CACHE_TTL_MS = 15_000;
const SESSION_USER_CACHE_MAX_ENTRIES = 500;

const sessionUserCache = new Map<
  string,
  { session: SessionUser; expiresAt: number }
>();
const inflightSessionLookups = new Map<string, Promise<SessionUser | null>>();
let cacheGeneration = 0;

export function invalidateSessionUserCache(userId?: string): void {
  cacheGeneration += 1;
  if (userId) {
    sessionUserCache.delete(userId);
    inflightSessionLookups.delete(userId);
    return;
  }
  sessionUserCache.clear();
  inflightSessionLookups.clear();
}

export function invalidateSessionUserCacheForOrg(orgId: string): void {
  cacheGeneration += 1;
  for (const [key, entry] of sessionUserCache.entries()) {
    if (entry.session.orgId === orgId) {
      sessionUserCache.delete(key);
    }
  }
  inflightSessionLookups.clear();
}

function readCachedSessionUser(userId: string): SessionUser | null {
  const cached = sessionUserCache.get(userId);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    sessionUserCache.delete(userId);
    return null;
  }
  return cached.session;
}

function writeCachedSessionUser(userId: string, session: SessionUser): void {
  if (
    !sessionUserCache.has(userId) &&
    sessionUserCache.size >= SESSION_USER_CACHE_MAX_ENTRIES
  ) {
    const oldestKey = sessionUserCache.keys().next().value;
    if (oldestKey !== undefined) {
      sessionUserCache.delete(oldestKey);
    }
  }
  sessionUserCache.set(userId, {
    session,
    expiresAt: Date.now() + SESSION_USER_CACHE_TTL_MS,
  });
}

/** Build a workspace session from Supabase user id + email (org member lookup). */
export async function buildSessionUserFromIds(
  userId: string,
  email: string,
): Promise<SessionUser | null> {
  const cached = readCachedSessionUser(userId);
  if (cached) {
    return cached;
  }

  const existing = inflightSessionLookups.get(userId);
  if (existing) {
    return existing;
  }

  const generationAtStart = cacheGeneration;
  const lookup = (async (): Promise<SessionUser | null> => {
    const member = await prisma.orgMember.findFirst({
      where: { userId },
      select: {
        organizationId: true,
        email: true,
        role: true,
        organization: {
          select: { name: true, type: true },
        },
      },
    });

    if (!member) return null;

    const resolvedEmail = email || member.email;
    const isSuperAdmin = isSuperAdminEmail(resolvedEmail);
    const accessTier = resolveAccessTier({
      email: resolvedEmail,
      role: member.role,
      isSuperAdmin,
    });

    const session: SessionUser = {
      id: userId,
      email: resolvedEmail,
      orgId: member.organizationId,
      orgName: member.organization.name,
      orgType: member.organization.type,
      role: member.role,
      isSuperAdmin,
      isOrgAdmin: isSuperAdmin || isOrgAdminRole(member.role),
      accessTier,
    };

    if (cacheGeneration === generationAtStart) {
      writeCachedSessionUser(userId, session);
    }
    return session;
  })().finally(() => {
    if (inflightSessionLookups.get(userId) === lookup) {
      inflightSessionLookups.delete(userId);
    }
  });

  inflightSessionLookups.set(userId, lookup);
  return lookup;
}