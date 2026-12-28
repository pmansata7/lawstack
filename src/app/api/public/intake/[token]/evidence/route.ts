import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { uploadClientIntakeEvidence } from "@/lib/client-intake/upload-evidence";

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

  const formData = await req.formData();
  const file = formData.get("file");
  const titleRaw = formData.get("title");
  const typeRaw = formData.get("type");
  const relativePathRaw = formData.get("relativePath");

  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "A valid file is required." }, { status: 400 });
  }

  const title =
    typeof titleRaw === "string" && titleRaw.trim().length > 0
      ? titleRaw.trim()
      : undefined;
  const type = typeof typeRaw === "string" ? typeRaw : undefined;
  const relativePath =
    typeof relativePathRaw === "string" && relativePathRaw.trim().length > 0
      ? relativePathRaw.trim()
      : null;

  const result = await uploadClientIntakeEvidence(token, file, {
    title,
    type,
    relativePath,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ evidence: result.evidence });
}