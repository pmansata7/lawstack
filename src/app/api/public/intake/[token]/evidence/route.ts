import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { intakeAccessDeniedResponse } from "@/lib/client-intake/intake-access";
import { getClientIntakeLinkMetaByToken } from "@/lib/client-intake/validate-link";
import { uploadClientIntakeEvidence } from "@/lib/client-intake/upload-evidence";
import { parsePublicIntakeEvidenceFields } from "@/lib/client-intake/public-evidence-form";

export const maxDuration = 120;

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const ip = clientIp(req);
  const limit = checkRateLimit(`public-intake-upload:${token}:${ip}`, 40, 3_600_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many uploads. Please wait and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec ?? 300) },
      },
    );
  }

  const link = await getClientIntakeLinkMetaByToken(token);
  if (!link) {
    return NextResponse.json(
      { error: "This intake link is not available." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  const denied = intakeAccessDeniedResponse(req, link);
  if (denied) return denied;

  const formData = await req.formData();
  const file = formData.get("file");
  const titleRaw = formData.get("title");
  const typeRaw = formData.get("type");
  const relativePathRaw = formData.get("relativePath");

  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "A valid file is required." }, { status: 400 });
  }

  const fieldInput: Record<string, unknown> = {};
  if (typeof titleRaw === "string" && titleRaw.length > 0) {
    fieldInput.title = titleRaw;
  }
  if (typeof typeRaw === "string" && typeRaw.length > 0) {
    fieldInput.type = typeRaw;
  }
  if (typeof relativePathRaw === "string" && relativePathRaw.length > 0) {
    fieldInput.relativePath = relativePathRaw;
  }

  const fields = parsePublicIntakeEvidenceFields(fieldInput);
  if (!fields.ok) {
    return NextResponse.json({ error: fields.error }, { status: 400 });
  }

  const result = await uploadClientIntakeEvidence(token, file, fields.value);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    evidence: {
      id: result.evidence.id,
      title: result.evidence.title,
      type: result.evidence.type,
    },
  });
}