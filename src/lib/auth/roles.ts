import { isSuperAdminEmail, isSuperAdminSession } from "./super-admin.ts";

export const ACCESS_TIERS = ["SUPER_ADMIN", "ORG_ADMIN", "END_USER"] as const;
export type AccessTier = (typeof ACCESS_TIERS)[number];

export const ORG_ROLE_VALUES = [
  "OWNER",
  "ADMIN",
  "ATTORNEY",
  "PARALEGAL",
  "VIEWER",
] as const;
export type OrgRoleValue = (typeof ORG_ROLE_VALUES)[number];

export const INVITABLE_ORG_ROLES = [
  "ADMIN",
  "ATTORNEY",
  "PARALEGAL",
  "VIEWER",
] as const;
export type InvitableOrgRole = (typeof INVITABLE_ORG_ROLES)[number];

const ORG_ADMIN_ROLES = new Set<string>(["OWNER", "ADMIN"]);
const END_USER_ROLES = new Set<string>(["ATTORNEY", "PARALEGAL", "VIEWER"]);
const ORG_ROLE_SET = new Set<string>(ORG_ROLE_VALUES);
const INVITABLE_ORG_ROLE_SET = new Set<string>(INVITABLE_ORG_ROLES);

export const MAX_GRANOLA_KEY_LENGTH = 512;

const FORBIDDEN_GRANOLA_PATCH_FIELDS = [
  "apiKey",
  "provider",
  "model",
  "analysisModel",
  "draftingModel",
  "temperature",
  "clearApiKey",
  "organizationId",
  "userId",
] as const;

export interface RoleSessionLike {
  id?: string | null;
  email?: string | null;
  role?: string | null;
  isSuperAdmin?: boolean;
}

export interface InvitableRoleOption {
  value: InvitableOrgRole;
  tier: Exclude<AccessTier, "SUPER_ADMIN">;
  label: string;
  shortLabel: string;
  description: string;
}

export const INVITABLE_ROLE_OPTIONS: readonly InvitableRoleOption[] = [
  {
    value: "ATTORNEY",
    tier: "END_USER",
    label: "End User · Lawyer / Attorney",
    shortLabel: "Lawyer (End User)",
    description:
      "Works on matters, drafting, and client intake. Can manage their own Granola key only.",
  },
  {
    value: "PARALEGAL",
    tier: "END_USER",
    label: "End User · Paralegal",
    shortLabel: "Paralegal (End User)",
    description:
      "Builds facts, timelines, evidence, and intake records. Can manage their own Granola key only.",
  },
  {
    value: "VIEWER",
    tier: "END_USER",
    label: "End User · Viewer",
    shortLabel: "Viewer (End User)",
    description:
      "Read-focused workspace member. Can manage their own Granola key only.",
  },
  {
    value: "ADMIN",
    tier: "ORG_ADMIN",
    label: "Org Admin",
    shortLabel: "Org Admin",
    description:
      "Key organization lead who invites users, manages roles, edits org settings, and manages only their own Granola key (never platform API keys).",
  },
] as const;

export const ACCESS_TIER_SUMMARY: readonly {
  tier: AccessTier;
  title: string;
  subtitle: string;
  capabilities: readonly string[];
}[] = [
  {
    tier: "SUPER_ADMIN",
    title: "Super Admin",
    subtitle: "Platform owner (Lawstack)",
    capabilities: [
      "Controls all platform AI API keys (OpenRouter, Cartesia, Anthropic, Bedrock) and model routing",
      "Accesses /admin console, Email Studio, Evals, and cross-organization administration",
      "Can manage any organization and their own personal Granola key",
    ],
  },
  {
    tier: "ORG_ADMIN",
    title: "Org Admin",
    subtitle: "Key person from the organization",
    capabilities: [
      "Invites teammates, assigns Org Admin or End User roles, and manages membership",
      "Edits organization details, public client intake URL, and firm templates",
      "Can update only their own personal Granola key — never platform AI API keys or other users' keys",
    ],
  },
  {
    tier: "END_USER",
    title: "End User",
    subtitle: "Lawyer, paralegal, or team member",
    capabilities: [
      "Creates and works on matters, evidence, transcripts, analysis, drafting, and client intake",
      "Invites lawyers, paralegals, and viewers to the organization (Org Admins manage roles)",
      "Can update their own personal Granola API key in Integrations",
      "Cannot modify organization settings or access platform API keys",
    ],
  },
] as const;

/** Tier overview cards on Team & Access — Super Admin is visible only to the platform owner email. */
export function accessTierSummaryForViewer(
  viewerEmail: string | null | undefined,
): readonly (typeof ACCESS_TIER_SUMMARY)[number][] {
  if (isSuperAdminEmail(viewerEmail)) {
    return ACCESS_TIER_SUMMARY;
  }
  return ACCESS_TIER_SUMMARY.filter((item) => item.tier !== "SUPER_ADMIN");
}

export function formatMemberAccessTierLabel(
  member: { accessTier: AccessTier; role: string },
  viewerEmail: string | null | undefined,
): string {
  if (
    member.accessTier === "SUPER_ADMIN" &&
    !isSuperAdminEmail(viewerEmail)
  ) {
    return formatOrgRoleDisplay(member.role);
  }
  return formatAccessTierLabel(member.accessTier);
}

export function normalizeOrgRole(
  role: string | null | undefined,
): OrgRoleValue | null {
  if (typeof role !== "string") return null;
  const upper = role.trim().toUpperCase();
  if (ORG_ROLE_SET.has(upper)) {
    return upper as OrgRoleValue;
  }
  return null;
}

export function isValidOrgRole(role: unknown): role is OrgRoleValue {
  return typeof role === "string" && ORG_ROLE_SET.has(role.trim().toUpperCase());
}

export function isInvitableOrgRole(role: unknown): role is InvitableOrgRole {
  return (
    typeof role === "string" &&
    INVITABLE_ORG_ROLE_SET.has(role.trim().toUpperCase())
  );
}

export function isOrgAdminRole(role: string | null | undefined): boolean {
  if (typeof role !== "string") return false;
  return ORG_ADMIN_ROLES.has(role.trim().toUpperCase());
}

export function isEndUserRole(role: string | null | undefined): boolean {
  if (typeof role !== "string") return false;
  return END_USER_ROLES.has(role.trim().toUpperCase());
}

export function resolveAccessTier(
  session: RoleSessionLike | null | undefined,
): AccessTier {
  if (isSuperAdminSession(session)) {
    return "SUPER_ADMIN";
  }
  if (isOrgAdminRole(session?.role)) {
    return "ORG_ADMIN";
  }
  return "END_USER";
}

export function isOrgAdminSession(
  session: RoleSessionLike | null | undefined,
): boolean {
  if (!session) return false;
  const tier = resolveAccessTier(session);
  return tier === "SUPER_ADMIN" || tier === "ORG_ADMIN";
}

export function canAccessSuperAdmin(
  session: RoleSessionLike | null | undefined,
): boolean {
  return isSuperAdminSession(session);
}

export function canManagePlatformApiKeys(
  session: RoleSessionLike | null | undefined,
): boolean {
  return isSuperAdminSession(session);
}

export function canManageOrganization(
  session: RoleSessionLike | null | undefined,
): boolean {
  return isOrgAdminSession(session);
}

export function canInviteOrgAdminRole(
  session: RoleSessionLike | null | undefined,
): boolean {
  return isOrgAdminSession(session);
}

/** Lawyers and paralegals can invite teammates; viewers are read-only. */
export function canInviteOrgMembers(
  session: RoleSessionLike | null | undefined,
): boolean {
  if (!session) return false;
  if (isOrgAdminSession(session)) return true;
  const role = normalizeOrgRole(session.role);
  return role === "ATTORNEY" || role === "PARALEGAL";
}

export function canManageOrgMembers(
  session: RoleSessionLike | null | undefined,
): boolean {
  return isOrgAdminSession(session);
}

export function canManageOwnGranolaKey(
  session: RoleSessionLike | null | undefined,
): boolean {
  return Boolean(session && (session.id || session.email));
}

export function formatAccessTierLabel(tier: AccessTier): string {
  switch (tier) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "ORG_ADMIN":
      return "Org Admin";
    case "END_USER":
      return "End User";
  }
}

export function formatOrgRoleDisplay(
  role: string,
  options?: { isSuperAdmin?: boolean; includeOwnerSuffix?: boolean },
): string {
  if (options?.isSuperAdmin) {
    return "Super Admin";
  }
  switch (role.trim().toUpperCase()) {
    case "OWNER":
      return options?.includeOwnerSuffix ? "Org Admin (Owner)" : "Org Admin";
    case "ADMIN":
      return "Org Admin";
    case "ATTORNEY":
      return "Lawyer";
    case "PARALEGAL":
      return "Paralegal";
    case "VIEWER":
      return "Viewer";
    default:
      return role;
  }
}

export function canEditMemberRole(params: {
  actorRole: string;
  actorIsSuperAdmin: boolean;
  actorUserId: string;
  targetRole: string;
  targetUserId: string;
  nextRole: string;
  orgAdminCount: number;
}): { ok: true; nextRole: OrgRoleValue } | { ok: false; error: string } {
  const actorCanManage =
    params.actorIsSuperAdmin || isOrgAdminRole(params.actorRole);
  if (!actorCanManage) {
    return {
      ok: false,
      error: "Only organization admins can change member roles.",
    };
  }

  const normalizedNext = normalizeOrgRole(params.nextRole);
  if (!normalizedNext) {
    return { ok: false, error: "Select a valid organization role." };
  }

  const normalizedActor = normalizeOrgRole(params.actorRole);
  const normalizedTarget = normalizeOrgRole(params.targetRole);

  if (
    normalizedNext === "OWNER" &&
    !params.actorIsSuperAdmin &&
    normalizedActor !== "OWNER"
  ) {
    return {
      ok: false,
      error: "Only an organization owner or super admin can assign the Owner role.",
    };
  }

  if (
    normalizedTarget === "OWNER" &&
    !params.actorIsSuperAdmin &&
    normalizedActor !== "OWNER"
  ) {
    return {
      ok: false,
      error: "Only an organization owner or super admin can modify an Owner's role.",
    };
  }

  const targetWasAdmin = isOrgAdminRole(normalizedTarget);
  const targetWillBeAdmin = isOrgAdminRole(normalizedNext);
  if (targetWasAdmin && !targetWillBeAdmin && params.orgAdminCount <= 1) {
    return {
      ok: false,
      error: "An organization must keep at least one Org Admin.",
    };
  }

  return { ok: true, nextRole: normalizedNext };
}

export function canRemoveOrgMember(params: {
  actorRole: string;
  actorIsSuperAdmin: boolean;
  actorUserId: string;
  targetRole: string;
  targetUserId: string;
  orgAdminCount: number;
}): { ok: true } | { ok: false; error: string } {
  const actorCanManage =
    params.actorIsSuperAdmin || isOrgAdminRole(params.actorRole);
  if (!actorCanManage) {
    return {
      ok: false,
      error: "Only organization admins can remove organization members.",
    };
  }

  if (params.actorUserId === params.targetUserId) {
    return {
      ok: false,
      error: "You cannot remove your own account from the organization.",
    };
  }

  const normalizedActor = normalizeOrgRole(params.actorRole);
  const normalizedTarget = normalizeOrgRole(params.targetRole);

  if (
    normalizedTarget === "OWNER" &&
    !params.actorIsSuperAdmin &&
    normalizedActor !== "OWNER"
  ) {
    return {
      ok: false,
      error: "Only an organization owner or super admin can remove an Owner.",
    };
  }

  if (isOrgAdminRole(normalizedTarget) && params.orgAdminCount <= 1) {
    return {
      ok: false,
      error: "Cannot remove the last remaining Org Admin from the organization.",
    };
  }

  return { ok: true };
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateInviteEmail(
  raw: unknown,
): { ok: true; email: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Enter a valid email address." };
  }
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !SIMPLE_EMAIL_REGEX.test(normalized)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  return { ok: true, email: normalized };
}

export function parseOrgInvitationInput(
  body: unknown,
  actor?: RoleSessionLike | null,
):
  | { ok: true; data: { email: string; role: InvitableOrgRole } }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;
  const emailResult = validateInviteEmail(record.email);
  if (!emailResult.ok) return emailResult;

  const rawRole = record.role === undefined ? "ATTORNEY" : record.role;
  if (typeof rawRole !== "string") {
    return { ok: false, error: "Select a valid role for this invitation." };
  }
  const upperRole = rawRole.trim().toUpperCase();
  if (!isInvitableOrgRole(upperRole)) {
    return {
      ok: false,
      error:
        "Invited users can be assigned Org Admin (ADMIN) or End User (ATTORNEY, PARALEGAL, VIEWER).",
    };
  }

  if (upperRole === "ADMIN" && actor && !canInviteOrgAdminRole(actor)) {
    return {
      ok: false,
      error: "Only Org Admins can invite another Org Admin.",
    };
  }

  return {
    ok: true,
    data: {
      email: emailResult.email,
      role: upperRole,
    },
  };
}

export function invitableRoleOptionsForSession(
  session: RoleSessionLike | null | undefined,
): readonly InvitableRoleOption[] {
  if (canInviteOrgAdminRole(session)) {
    return INVITABLE_ROLE_OPTIONS;
  }
  return INVITABLE_ROLE_OPTIONS.filter((option) => option.value !== "ADMIN");
}

export type PersonalGranolaKeyPatch =
  | { action: "set"; granolaApiKey: string }
  | { action: "clear" };

export function parsePersonalGranolaKeyPatch(
  body: unknown,
):
  | { ok: true; data: PersonalGranolaKeyPatch }
  | { ok: false; error: string; forbidden?: boolean } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;

  for (const field of FORBIDDEN_GRANOLA_PATCH_FIELDS) {
    if (record[field] !== undefined) {
      return {
        ok: false,
        error:
          "Only your personal Granola API key can be updated here. Platform AI API keys are restricted to Super Admin.",
        forbidden: true,
      };
    }
  }

  if (record.clearGranolaApiKey === true) {
    return { ok: true, data: { action: "clear" } };
  }

  if (typeof record.granolaApiKey !== "string") {
    return {
      ok: false,
      error: "Provide a Granola API key or set clearGranolaApiKey to true.",
    };
  }

  const trimmed = record.granolaApiKey.trim();
  if (!trimmed) {
    return { ok: false, error: "Granola API key cannot be empty." };
  }

  if (trimmed.length > MAX_GRANOLA_KEY_LENGTH) {
    return {
      ok: false,
      error: `Granola API key must be ${MAX_GRANOLA_KEY_LENGTH} characters or fewer.`,
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      ok: false,
      error: "Granola API key cannot contain whitespace.",
    };
  }

  return {
    ok: true,
    data: {
      action: "set",
      granolaApiKey: trimmed,
    },
  };
}
