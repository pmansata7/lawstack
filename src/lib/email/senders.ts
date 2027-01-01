import { getEmailSiteUrl } from "./config";
import { sendEmailViaResend, type SendEmailResult } from "./resend";
import {
  renderClientIntakeCompletedEmail,
  renderClientIntakeInviteEmail,
  renderIntakeAccessCodeEmail,
  renderPublicIntakeExpiryWarningEmail,
  renderPublicIntakeLinkEmail,
  renderInviteUserEmail,
  renderDraftCommentMentionEmail,
  renderTaskAssignedEmail,
  renderWelcomeEmail,
} from "./templates";

function formatEmailDate(value: Date | string): string {
  return value instanceof Date
    ? value.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : value;
}

export async function sendWelcomeEmail(params: {
  to: string;
  orgName: string;
  orgType?: string | null;
  fullName?: string | null;
  siteUrl?: string;
}): Promise<SendEmailResult> {
  const rendered = renderWelcomeEmail({
    orgName: params.orgName,
    orgType: params.orgType,
    fullName: params.fullName,
    recipientEmail: params.to,
    siteUrl: params.siteUrl ?? getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "workspace" },
      { name: "template", value: "welcome" },
    ],
  });
}

export async function sendClientIntakeInviteEmail(params: {
  to: string;
  firmName: string;
  intakeUrl: string;
  clientName?: string | null;
  caseTitle?: string | null;
  intakeKindLabel?: string | null;
  attorneyEmail?: string | null;
  expiresAt?: Date | string | null;
  voicePhoneNumber?: string | null;
  voicePin?: string | null;
  purpose?: "intake" | "document_upload";
  siteUrl?: string;
}): Promise<SendEmailResult> {
  const formattedExpiry = params.expiresAt
    ? formatEmailDate(params.expiresAt)
    : null;

  const rendered = renderClientIntakeInviteEmail({
    firmName: params.firmName,
    intakeUrl: params.intakeUrl,
    clientName: params.clientName,
    caseTitle: params.caseTitle,
    intakeKindLabel: params.intakeKindLabel,
    attorneyEmail: params.attorneyEmail,
    expiresAt: formattedExpiry,
    voicePhoneNumber: params.voicePhoneNumber,
    voicePin: params.voicePin,
    purpose: params.purpose,
    recipientEmail: params.to,
    siteUrl: params.siteUrl ?? getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo: params.attorneyEmail?.trim() || undefined,
    tags: [
      { name: "category", value: "client_intake" },
      {
        name: "template",
        value:
          params.purpose === "document_upload"
            ? "client_intake_upload"
            : "client_intake_invite",
      },
    ],
  });
}

export async function sendPublicIntakeLinkEmail(params: {
  to: string;
  firmName: string;
  intakeUrl: string;
  clientName?: string | null;
  expiresAt: Date | string;
  voicePhoneNumber?: string | null;
  voicePin?: string | null;
  siteUrl?: string;
}): Promise<SendEmailResult> {
  const rendered = renderPublicIntakeLinkEmail({
    firmName: params.firmName,
    intakeUrl: params.intakeUrl,
    clientName: params.clientName,
    expiresAt: formatEmailDate(params.expiresAt),
    voicePhoneNumber: params.voicePhoneNumber,
    voicePin: params.voicePin,
    recipientEmail: params.to,
    siteUrl: params.siteUrl ?? getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "client_intake" },
      { name: "template", value: "public_intake_link" },
    ],
  });
}

export async function sendPublicIntakeExpiryWarningEmail(params: {
  to: string;
  firmName: string;
  intakeUrl: string;
  clientName?: string | null;
  expiresAt: Date | string;
  daysRemaining: number;
  siteUrl?: string;
}): Promise<SendEmailResult> {
  const rendered = renderPublicIntakeExpiryWarningEmail({
    firmName: params.firmName,
    intakeUrl: params.intakeUrl,
    clientName: params.clientName,
    deletionDate: formatEmailDate(params.expiresAt),
    daysRemaining: params.daysRemaining,
    recipientEmail: params.to,
    siteUrl: params.siteUrl ?? getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "client_intake" },
      { name: "template", value: "public_intake_expiry_warning" },
    ],
  });
}

export async function sendIntakeAccessCodeEmail(params: {
  to: string;
  firmName: string;
  code: string;
  expiresMinutes: number;
}): Promise<SendEmailResult> {
  const rendered = renderIntakeAccessCodeEmail({
    firmName: params.firmName,
    code: params.code,
    expiresMinutes: params.expiresMinutes,
    recipientEmail: params.to,
    siteUrl: getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "client_intake" },
      { name: "template", value: "intake_access_code" },
    ],
  });
}

export async function sendClientIntakeCompletedEmail(params: {
  to: string;
  caseId: string;
  caseTitle: string;
  clientLabel?: string | null;
  clientName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  firmName?: string | null;
  factsCount: number;
  timelineCount: number;
  witnessesCount: number;
  damagesCount: number;
  evidenceRequests: string[];
  siteUrl?: string;
}): Promise<SendEmailResult> {
  const rendered = renderClientIntakeCompletedEmail({
    caseId: params.caseId,
    caseTitle: params.caseTitle,
    clientLabel: params.clientLabel,
    clientName: params.clientName,
    clientEmail: params.clientEmail,
    clientPhone: params.clientPhone,
    firmName: params.firmName,
    factsCount: params.factsCount,
    timelineCount: params.timelineCount,
    witnessesCount: params.witnessesCount,
    damagesCount: params.damagesCount,
    evidenceRequests: params.evidenceRequests,
    recipientEmail: params.to,
    siteUrl: params.siteUrl ?? getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "client_intake" },
      { name: "template", value: "client_intake_completed" },
    ],
  });
}

export async function sendTaskAssignedEmail(params: {
  to: string;
  caseId: string;
  caseTitle: string;
  taskTitle: string;
  taskDescription?: string | null;
  claimElement?: string | null;
  dueDate?: Date | string | null;
  assignedByEmail: string;
  firmName?: string | null;
  siteUrl?: string;
}): Promise<SendEmailResult> {
  const formattedDue =
    params.dueDate instanceof Date
      ? params.dueDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : params.dueDate ?? null;

  const rendered = renderTaskAssignedEmail({
    caseId: params.caseId,
    caseTitle: params.caseTitle,
    taskTitle: params.taskTitle,
    taskDescription: params.taskDescription,
    claimElement: params.claimElement,
    dueDate: formattedDue,
    assignedByEmail: params.assignedByEmail,
    recipientEmail: params.to,
    firmName: params.firmName,
    siteUrl: params.siteUrl ?? getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo: params.assignedByEmail,
    tags: [
      { name: "category", value: "collaboration" },
      { name: "template", value: "task_assigned" },
    ],
  });
}

export async function sendDraftCommentMentionEmail(params: {
  to: string;
  caseId: string;
  caseTitle: string;
  draftTitle: string;
  sectionLabel?: string | null;
  commentExcerpt: string;
  authorEmail: string;
  firmName?: string | null;
  siteUrl?: string;
}): Promise<SendEmailResult> {
  const rendered = renderDraftCommentMentionEmail({
    caseId: params.caseId,
    caseTitle: params.caseTitle,
    draftTitle: params.draftTitle,
    sectionLabel: params.sectionLabel,
    commentExcerpt: params.commentExcerpt,
    authorEmail: params.authorEmail,
    recipientEmail: params.to,
    firmName: params.firmName,
    siteUrl: params.siteUrl ?? getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo: params.authorEmail,
    tags: [
      { name: "category", value: "collaboration" },
      { name: "template", value: "draft_comment_mention" },
    ],
  });
}

export async function sendOrgInvitationEmail(params: {
  to: string;
  orgName: string;
  actionUrl: string;
  inviterEmail: string;
  roleLabel?: string | null;
  siteUrl?: string;
}): Promise<SendEmailResult> {
  const rendered = renderInviteUserEmail({
    actionUrl: params.actionUrl,
    orgName: params.orgName,
    inviterEmail: params.inviterEmail,
    roleLabel: params.roleLabel,
    recipientEmail: params.to,
    siteUrl: params.siteUrl ?? getEmailSiteUrl(),
  });

  return sendEmailViaResend({
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo: params.inviterEmail,
    tags: [
      { name: "category", value: "workspace" },
      { name: "template", value: "invite_user" },
    ],
  });
}
