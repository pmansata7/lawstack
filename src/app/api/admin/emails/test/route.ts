import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth/session-from-request";
import { isSuperAdminSession } from "@/lib/auth/super-admin";
import { sendEmailViaResend } from "@/lib/email/resend";
import {
  EMAIL_TEMPLATE_CATALOG,
  renderSampleEmail,
  type EmailTemplateId,
} from "@/lib/email/templates";

const validTemplateIds = new Set<string>(EMAIL_TEMPLATE_CATALOG.map((t) => t.id));

const testEmailSchema = z.object({
  templateId: z
    .string()
    .refine((value): value is EmailTemplateId => validTemplateIds.has(value), {
      message: "Unknown email template.",
    }),
  to: z.string().trim().email("Enter a valid destination email address.").optional(),
});

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSuperAdminSession(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = testEmailSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 },
    );
  }

  const recipient = parsed.data.to ?? session.email;
  const origin = req.nextUrl.origin;
  const rendered = renderSampleEmail(parsed.data.templateId, origin, recipient);

  const result = await sendEmailViaResend({
    to: recipient,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "admin_test" },
      { name: "template", value: parsed.data.templateId },
    ],
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.skipped ? 503 : 502 },
    );
  }

  return NextResponse.json({ ok: true, id: result.id, to: recipient });
}
