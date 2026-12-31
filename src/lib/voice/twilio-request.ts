import "server-only";

import twilio from "twilio";
import { NextRequest } from "next/server";

export function validateTwilioRequest(
  req: NextRequest,
  params: Record<string, string>,
  authTokenOverride?: string | null,
): boolean {
  const authToken =
    authTokenOverride !== undefined
      ? authTokenOverride?.trim()
      : process.env.TWILIO_AUTH_TOKEN?.trim();
  if (!authToken) return false;

  const signature = req.headers.get("x-twilio-signature");
  if (!signature) return false;

  const url = req.nextUrl.toString();
  return twilio.validateRequest(authToken, signature, url, params);
}

export function formBodyToRecord(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === "string") out[key] = value;
  });
  return out;
}