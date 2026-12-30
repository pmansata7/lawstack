import { Resend } from "resend";
import {
  getEmailFromAddress,
  getEmailReplyToAddress,
  getResendApiKey,
} from "./config";

let cachedClient: { apiKey: string; client: Resend } | null = null;

async function getResendClient(): Promise<Resend | null> {
  const apiKey = await getResendApiKey();
  if (!apiKey) return null;
  if (cachedClient && cachedClient.apiKey === apiKey) {
    return cachedClient.client;
  }
  const client = new Resend(apiKey);
  cachedClient = { apiKey, client };
  return client;
}

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  from?: string;
  replyTo?: string | string[];
  tags?: Array<{ name: string; value: string }>;
  idempotencyKey?: string;
}

export type SendEmailResult =
  | { ok: true; id: string }
  | { ok: false; skipped?: boolean; error: string };

export async function sendEmailViaResend(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const client = await getResendClient();
  if (!client) {
    console.warn(
      `[email] RESEND_API_KEY is not set; skipped sending "${input.subject}"`,
    );
    return {
      ok: false,
      skipped: true,
      error: "RESEND_API_KEY is not configured.",
    };
  }

  const from = input.from?.trim() || (await getEmailFromAddress());
  const replyTo =
    input.replyTo ?? (await getEmailReplyToAddress()) ?? undefined;

  try {
    const { data, error } = await client.emails.send(
      {
        from,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
        replyTo,
        tags: input.tags,
      },
      input.idempotencyKey
        ? { idempotencyKey: input.idempotencyKey }
        : undefined,
    );

    if (error) {
      console.error("[email] Resend send failed:", error);
      return {
        ok: false,
        error: error.message || "Resend failed to send email.",
      };
    }

    return { ok: true, id: data?.id ?? "sent" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown Resend error";
    console.error("[email] Resend exception:", err);
    return { ok: false, error: message };
  }
}