import { NextRequest, NextResponse } from "next/server";
import {
  getEmailSiteUrl,
  getSupabaseAuthHookSecret,
  isResendConfigured,
} from "@/lib/email/config";
import { sendEmailViaResend } from "@/lib/email/resend";
import {
  buildEmailsForSupabaseAuthHook,
  verifyStandardWebhookSignature,
  type SupabaseAuthHookPayload,
} from "@/lib/email/supabase-hook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hookErrorResponse(status: number, message: string) {
  return NextResponse.json(
    {
      error: {
        http_code: status,
        message,
      },
    },
    { status },
  );
}

/**
 * Supabase Auth "Send Email" Hook endpoint.
 *
 * Configure in Supabase Dashboard → Authentication → Hooks → Send Email (HTTPS):
 *   URL:    https://<your-domain>/api/auth/send-email
 *   Secret: SUPABASE_AUTH_HOOK_SECRET (v1,whsec_...)
 */
export async function POST(request: NextRequest) {
  const hookSecret = await getSupabaseAuthHookSecret();
  if (!hookSecret) {
    console.error("[auth/send-email] SUPABASE_AUTH_HOOK_SECRET is not set.");
    return hookErrorResponse(
      500,
      "Auth email hook secret is not configured on the server.",
    );
  }

  if (!(await isResendConfigured())) {
    console.error("[auth/send-email] RESEND_API_KEY is not set.");
    return hookErrorResponse(
      500,
      "Resend API key is not configured on the server.",
    );
  }

  const rawBody = await request.text();
  const verification = verifyStandardWebhookSignature(
    rawBody,
    {
      webhookId: request.headers.get("webhook-id"),
      webhookTimestamp: request.headers.get("webhook-timestamp"),
      webhookSignature: request.headers.get("webhook-signature"),
    },
    hookSecret,
  );

  if (!verification.valid) {
    console.warn("[auth/send-email] Rejected webhook:", verification.reason);
    return hookErrorResponse(401, verification.reason);
  }

  let payload: SupabaseAuthHookPayload;
  try {
    payload = JSON.parse(rawBody) as SupabaseAuthHookPayload;
  } catch {
    return hookErrorResponse(400, "Invalid JSON payload.");
  }

  if (!payload?.user?.email || !payload?.email_data?.email_action_type) {
    return hookErrorResponse(400, "Incomplete Supabase Auth hook payload.");
  }

  const configuredSiteUrl = getEmailSiteUrl() || request.nextUrl.origin;
  const prepared = buildEmailsForSupabaseAuthHook(payload, configuredSiteUrl);
  const webhookId = request.headers.get("webhook-id");

  const results = await Promise.all(
    prepared.map((item, index) =>
      sendEmailViaResend({
        to: item.to,
        subject: item.email.subject,
        html: item.email.html,
        text: item.email.text,
        tags: [
          { name: "category", value: "auth" },
          {
            name: "action",
            value: item.actionType.replace(/[^a-zA-Z0-9_-]/g, "_"),
          },
        ],
        idempotencyKey: webhookId ? `${webhookId}-${index}` : undefined,
      }),
    ),
  );

  const failed = results.find((result) => !result.ok);
  if (failed && !failed.ok) {
    return hookErrorResponse(500, failed.error);
  }

  // Supabase Auth Send Email Hooks expect an empty 200 JSON object on success.
  return NextResponse.json({}, { status: 200 });
}
