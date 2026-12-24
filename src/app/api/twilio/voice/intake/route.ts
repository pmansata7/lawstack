import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { handleTwilioIntakeWebhook } from "@/lib/client-intake/twilio-intake";
import {
  findOrganizationIdByTwilioToNumber,
  getOrgTwilioCredentials,
} from "@/lib/client-intake/voice-config";
import {
  getClientIntakeLinkByToken,
} from "@/lib/client-intake/validate-link";
import {
  formBodyToRecord,
  validateTwilioRequest,
} from "@/lib/voice/twilio-request";

export const runtime = "nodejs";

function twimlResponse(xml: string) {
  return new NextResponse(xml, {
    status: 200,
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  });
}

async function resolveTwilioAuthToken(
  req: NextRequest,
  params: Record<string, string>,
): Promise<string | null> {
  const token = req.nextUrl.searchParams.get("token");
  if (token?.trim()) {
    const link = await getClientIntakeLinkByToken(token.trim());
    if (link) {
      const creds = await getOrgTwilioCredentials(link.organizationId);
      if (creds) return creds.authToken;
    }
  }

  const to = params.To ?? params.Called ?? "";
  if (to) {
    const orgId = await findOrganizationIdByTwilioToNumber(to);
    if (orgId) {
      const creds = await getOrgTwilioCredentials(orgId);
      if (creds) return creds.authToken;
    }
  }

  return process.env.TWILIO_AUTH_TOKEN?.trim() ?? null;
}

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const params = formBodyToRecord(formData);

  const skipValidate = process.env.TWILIO_SKIP_SIGNATURE_VALIDATE === "1";
  if (!skipValidate) {
    const authToken = await resolveTwilioAuthToken(req, params);
    if (!authToken || !validateTwilioRequest(req, params, authToken)) {
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  const callSid = params.CallSid ?? "unknown";
  const limit = checkRateLimit(`twilio-intake:${callSid}`, 120, 60_000);
  if (!limit.allowed) {
    return twimlResponse(
      '<?xml version="1.0" encoding="UTF-8"?><Response><Say>Too many requests. Please try again later.</Say><Hangup/></Response>',
    );
  }

  const token = req.nextUrl.searchParams.get("token");
  const phaseParam = req.nextUrl.searchParams.get("phase");
  const phase =
    phaseParam === "speech" || phaseParam === "pin"
      ? phaseParam
      : "start";

  const xml = await handleTwilioIntakeWebhook({
    token,
    phase,
    callSid,
    speechResult: params.SpeechResult ?? null,
    digits: params.Digits ?? null,
  });

  return twimlResponse(xml);
}