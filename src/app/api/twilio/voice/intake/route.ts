import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { getEffectivePlatformEnv } from "@/lib/ai/platform-config";
import { isTwilioVoiceConfigured } from "@/lib/client-intake/voice-config";
import { handleTwilioIntakeWebhook } from "@/lib/client-intake/twilio-intake";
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

export async function POST(req: NextRequest) {
  if (!(await isTwilioVoiceConfigured())) {
    return twimlResponse(
      '<?xml version="1.0" encoding="UTF-8"?><Response><Say>Phone intake is not available.</Say><Hangup/></Response>',
    );
  }

  const formData = await req.formData();
  const params = formBodyToRecord(formData);

  const skipValidate = process.env.TWILIO_SKIP_SIGNATURE_VALIDATE === "1";
  const platformEnv = await getEffectivePlatformEnv();
  if (
    !skipValidate &&
    !validateTwilioRequest(req, params, platformEnv.TWILIO_AUTH_TOKEN ?? null)
  ) {
    return new NextResponse("Forbidden", { status: 403 });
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