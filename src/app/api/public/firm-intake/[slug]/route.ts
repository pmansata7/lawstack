import { NextRequest, NextResponse } from "next/server";
import {
  FIRM_INTAKE_COOKIE,
  FirmIntakeRateLimitError,
  clearFirmIntakeCookieOptions,
  findUsableFirmIntakeTokenForOrg,
  firmIntakeCookieOptions,
  getOrganizationForPublicFirmIntake,
  resolveFirmIntakeTokenForOrg,
} from "@/lib/client-intake/firm-intake-session";
import {
  CLIENT_CONTACT_REQUIRED_ERROR,
  validateClientIntakeContact,
} from "@/lib/client-intake/contact";
import { sendPublicIntakeContinuationEmail } from "@/lib/client-intake/public-lifecycle-service";
import { getClientIntakeLinkByToken } from "@/lib/client-intake/validate-link";
import { getPublicIntakeMeta } from "@/lib/client-intake/service";
import {
  isIntakeAccessLocked,
  issueIntakeAccessTicket,
} from "@/lib/client-intake/intake-access";
import { checkRateLimit } from "@/lib/rate-limit";

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

/** Public metadata only — does not create intake sessions or reveal other orgs. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const ip = clientIp(req);
  const limit = checkRateLimit(`firm-intake-meta:${slug.toLowerCase()}:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 60) } },
    );
  }

  const org = await getOrganizationForPublicFirmIntake(slug);
  if (!org) {
    return NextResponse.json({ error: "Intake is not available." }, { status: 404 });
  }

  return NextResponse.json({
    firmName: org.name,
    slug: org.intakeSlug,
  });
}

/**
 * Starts (with validated contact details) or resumes a browser's public firm intake draft
 * and persists its httpOnly cookie.
 *
 * Never creates an anonymous empty draft — contact details (name, email, phone) are
 * required so we can email the prospective client their private 30-day intake link.
 * The law firm never sees this draft until the client finishes and submits all details.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const org = await getOrganizationForPublicFirmIntake(slug);
  if (!org) {
    return NextResponse.json({ error: "Intake is not available." }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const startNew = Boolean(body && typeof body === "object" && body.startNew === true);
  const existingToken = req.cookies.get(FIRM_INTAKE_COOKIE)?.value?.trim() || null;

  const rawContact =
    body && typeof body === "object" && body.contact && typeof body.contact === "object"
      ? body.contact
      : body && typeof body === "object" && ("name" in body || "email" in body || "phone" in body)
        ? body
        : null;

  // If resuming an existing usable session without submitting new contact info, return it directly.
  if (!startNew && !rawContact && existingToken) {
    const usable = await findUsableFirmIntakeTokenForOrg(org.id, existingToken);
    if (usable) {
      return NextResponse.json(
        {
          ...(await resumeIntakeAccess(await getClientIntakeLinkByToken(usable))),
          emailSent: false,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  if (!rawContact) {
    return NextResponse.json(
      {
        error: CLIENT_CONTACT_REQUIRED_ERROR,
        code: "CONTACT_REQUIRED",
      },
      { status: 400 },
    );
  }

  const validatedContact = validateClientIntakeContact({
    name: rawContact.name ?? rawContact.clientName,
    email: rawContact.email ?? rawContact.clientEmail,
    phone: rawContact.phone ?? rawContact.clientPhone,
  });
  if (!validatedContact.ok) {
    return NextResponse.json(
      {
        error: validatedContact.error,
        fieldErrors: validatedContact.fieldErrors,
        code: "CONTACT_REQUIRED",
      },
      { status: 400 },
    );
  }

  let resolved: { token: string; created: boolean };
  try {
    resolved = await resolveFirmIntakeTokenForOrg(org, {
      clientIp: clientIp(req),
      existingToken,
      forceNew: startNew,
      contact: validatedContact.contact,
    });
  } catch (error) {
    if (error instanceof FirmIntakeRateLimitError || (error instanceof Error && error.message === "rate_limited")) {
      const retryAfterSec = error instanceof FirmIntakeRateLimitError ? error.retryAfterSec : 60;
      return NextResponse.json(
        { error: "rate_limited" },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
      );
    }
    throw error;
  }

  const link = await getClientIntakeLinkByToken(resolved.token);
  let emailSent = false;
  if (link && resolved.created) {
    const emailResult = await sendPublicIntakeContinuationEmail({
      link,
      firmName: org.name,
      origin: req.nextUrl.origin,
    }).catch((err) => {
      console.warn("[public-intake] Failed to send 30-day continuation email:", err);
      return { ok: false as const, error: "Email delivery failed" };
    });
    emailSent = emailResult.ok;
  }

  const response = NextResponse.json(
    {
      token: resolved.token,
      ...(await resumeIntakeAccess(link)),
      emailSent,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  if (existingToken !== resolved.token) {
    response.cookies.set(FIRM_INTAKE_COOKIE, resolved.token, firmIntakeCookieOptions());
  }
  return response;
}

/**
 * Intake details for an intake that is not locked. The first open starts it and
 * returns a ticket for this tab; a locked intake returns no details or ticket.
 */
async function resumeIntakeAccess(link: Awaited<ReturnType<typeof getClientIntakeLinkByToken>>) {
  if (!link || isIntakeAccessLocked(link)) return {};
  const [meta, accessToken] = await Promise.all([
    getPublicIntakeMeta(link),
    issueIntakeAccessTicket(link),
  ]);
  return { meta, accessToken };
}

/** Clears the browser's public intake session cookie without creating a new draft row. */
export async function DELETE() {
  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(FIRM_INTAKE_COOKIE, "", clearFirmIntakeCookieOptions());
  return response;
}