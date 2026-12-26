export const ORG_TYPE_VALUES = ["LAW_FIRM", "IN_HOUSE", "COURT"] as const;

export type OrganizationTypeValue = (typeof ORG_TYPE_VALUES)[number];

export const ORG_TYPE_OPTIONS: readonly {
  value: OrganizationTypeValue;
  label: string;
}[] = [
  { value: "LAW_FIRM", label: "Law Firm" },
  { value: "IN_HOUSE", label: "In-House Legal" },
  { value: "COURT", label: "Court" },
];

export const MAX_ORG_NAME_LENGTH = 120;
export const MAX_ORG_WEBSITE_LENGTH = 255;

const ORG_EDITOR_ROLES = new Set(["OWNER", "ADMIN"]);
const ORG_TYPE_SET = new Set<string>(ORG_TYPE_VALUES);

export function canEditOrganizationDetails(
  role: string,
  isSuperAdmin = false,
): boolean {
  if (isSuperAdmin) return true;
  return ORG_EDITOR_ROLES.has(role.trim().toUpperCase());
}

export function validateOrganizationName(
  raw: unknown,
): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Organization name is required." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Organization name cannot be empty." };
  }
  if (trimmed.length > MAX_ORG_NAME_LENGTH) {
    return {
      ok: false,
      error: `Organization name must be ${MAX_ORG_NAME_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, name: trimmed };
}

export function validateOrganizationType(
  raw: unknown,
): { ok: true; type: OrganizationTypeValue } | { ok: false; error: string } {
  if (typeof raw !== "string" || !ORG_TYPE_SET.has(raw)) {
    return { ok: false, error: "Select a valid organization type." };
  }
  return { ok: true, type: raw as OrganizationTypeValue };
}

export function validateOrganizationWebsite(
  raw: unknown,
): { ok: true; website: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) {
    return { ok: true, website: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "Website must be a valid URL." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, website: null };
  }
  if (/\s/.test(trimmed)) {
    return { ok: false, error: "Website URL cannot contain spaces." };
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      error: "Enter a valid website URL (for example, https://yourfirm.com).",
    };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Website must start with http:// or https://." };
  }

  const hostname = parsed.hostname;
  if (
    !hostname ||
    !hostname.includes(".") ||
    hostname.startsWith(".") ||
    hostname.endsWith(".")
  ) {
    return {
      ok: false,
      error: "Enter a valid website domain (for example, https://yourfirm.com).",
    };
  }

  const normalized =
    parsed.pathname === "/" && !parsed.search && !parsed.hash
      ? parsed.origin
      : parsed.toString();

  if (normalized.length > MAX_ORG_WEBSITE_LENGTH) {
    return {
      ok: false,
      error: `Website URL must be ${MAX_ORG_WEBSITE_LENGTH} characters or fewer.`,
    };
  }

  return { ok: true, website: normalized };
}

export interface OrganizationDetailsPatch {
  name?: string;
  type?: OrganizationTypeValue;
  website?: string | null;
}

export function parseOrganizationDetailsPatch(
  body: unknown,
):
  | { ok: true; data: OrganizationDetailsPatch }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;
  const data: OrganizationDetailsPatch = {};

  if ("name" in record) {
    const validatedName = validateOrganizationName(record.name);
    if (!validatedName.ok) return validatedName;
    data.name = validatedName.name;
  }

  if ("type" in record) {
    const validatedType = validateOrganizationType(record.type);
    if (!validatedType.ok) return validatedType;
    data.type = validatedType.type;
  }

  if ("website" in record) {
    const validatedWebsite = validateOrganizationWebsite(record.website);
    if (!validatedWebsite.ok) return validatedWebsite;
    data.website = validatedWebsite.website;
  }

  if (Object.keys(data).length === 0) {
    return { ok: false, error: "No changes provided." };
  }

  return { ok: true, data };
}
