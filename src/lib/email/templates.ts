import {
  hasOtpCode,
  renderBulletList,
  renderCalloutBanner,
  renderDocketSummaryCard,
  renderEmailLayout,
  renderFallbackLink,
  renderOtpCodeCard,
  renderParagraph,
  renderPrimaryButton,
  renderQuotedExcerpt,
  renderStepList,
  type DocketRow,
} from "./layout.ts";

export interface RenderedEmail {
  subject: string;
  previewText: string;
  html: string;
  text: string;
}

export type EmailTemplateId =
  | "magic_link"
  | "confirm_signup"
  | "reset_password"
  | "invite_user"
  | "email_change"
  | "reauthentication"
  | "welcome"
  | "client_intake_invite"
  | "public_intake_link"
  | "public_intake_expiry_warning"
  | "intake_access_code"
  | "client_intake_completed"
  | "task_assigned"
  | "draft_comment_mention"
  | "security_notice";

export type SecurityNoticeActionType =
  | "password_changed_notification"
  | "email_changed_notification"
  | "phone_changed_notification"
  | "mfa_factor_enrolled_notification"
  | "mfa_factor_unenrolled_notification";

export interface EmailTemplateMeta {
  id: EmailTemplateId;
  name: string;
  category: "Auth" | "Workspace" | "Client Intake" | "Collaboration";
  trigger: string;
  description: string;
  supabaseTemplateKey?:
    | "magic_link"
    | "confirmation"
    | "recovery"
    | "invite"
    | "email_change"
    | "reauthentication";
}

export const EMAIL_TEMPLATE_CATALOG: EmailTemplateMeta[] = [
  {
    id: "magic_link",
    name: "Magic Link Sign-In",
    category: "Auth",
    trigger: "Supabase signInWithOtp (/login)",
    description: "Passwordless one-click sign-in link with backup one-time code.",
    supabaseTemplateKey: "magic_link",
  },
  {
    id: "confirm_signup",
    name: "Confirm Account",
    category: "Auth",
    trigger: "Supabase signUp (/signup)",
    description: "Email verification for new attorneys and court teams.",
    supabaseTemplateKey: "confirmation",
  },
  {
    id: "reset_password",
    name: "Reset Password",
    category: "Auth",
    trigger: "Supabase resetPasswordForEmail (/forgot-password)",
    description: "Single-use password recovery link with clear security guidance.",
    supabaseTemplateKey: "recovery",
  },
  {
    id: "invite_user",
    name: "Workspace Invitation",
    category: "Auth",
    trigger: "Supabase inviteUserByEmail",
    description: "Branded invitation to join a firm or court workspace.",
    supabaseTemplateKey: "invite",
  },
  {
    id: "email_change",
    name: "Confirm Email Change",
    category: "Auth",
    trigger: "Supabase updateUser({ email })",
    description: "Confirms a new sign-in email address with a docket-style summary.",
    supabaseTemplateKey: "email_change",
  },
  {
    id: "reauthentication",
    name: "Security Verification Code",
    category: "Auth",
    trigger: "Supabase reauthenticate",
    description: "High-visibility one-time security verification code.",
    supabaseTemplateKey: "reauthentication",
  },
  {
    id: "welcome",
    name: "Welcome to Lawstack",
    category: "Workspace",
    trigger: "New organization provisioned",
    description: "Onboarding roadmap after workspace creation (Setup, Record, Draft).",
  },
  {
    id: "client_intake_invite",
    name: "Client Intake Invitation",
    category: "Client Intake",
    trigger: "Attorney emails intake link",
    description: "Firm-branded invite so clients can submit facts and optional phone intake.",
  },
  {
    id: "public_intake_link",
    name: "Public Intake Link (30-Day Window)",
    category: "Client Intake",
    trigger: "Prospective client starts public firm intake",
    description:
      "Emails the prospective client their private continuation link with 30 days to complete before automatic deletion.",
  },
  {
    id: "public_intake_expiry_warning",
    name: "Public Intake Deletion Warning (7 Days)",
    category: "Client Intake",
    trigger: "7 days before unfinished public intake is deleted",
    description:
      "Reminds the prospective client that their intake link and details will be deleted so they can choose to submit or ignore.",
  },
  {
    id: "intake_access_code",
    name: "Intake Security Code",
    category: "Client Intake",
    trigger: "Client reopens an intake in a new tab",
    description:
      "Emails a one-time code the client enters to reopen an intake that was started or submitted earlier.",
  },
  {
    id: "client_intake_completed",
    name: "Client Intake Submitted",
    category: "Client Intake",
    trigger: "Client completes public intake",
    description: "Notifies the responsible attorney with extracted facts, timeline, and evidence counts.",
  },
  {
    id: "task_assigned",
    name: "Matter Task Assigned",
    category: "Collaboration",
    trigger: "Task assigned to teammate",
    description: "Alerts co-counsel or paralegals when an element gap or matter task is assigned.",
  },
  {
    id: "draft_comment_mention",
    name: "Draft Comment Mention",
    category: "Collaboration",
    trigger: "@mention in brief review comment",
    description: "Notifies a teammate when they are tagged in a draft review comment.",
  },
  {
    id: "security_notice",
    name: "Account Security Notice",
    category: "Auth",
    trigger: "Supabase security notification emails",
    description:
      "Automated notices when passwords, emails, phone numbers, or MFA settings change.",
  },
];

function firstNameFrom(name?: string | null): string | null {
  const cleaned = name?.trim();
  if (!cleaned) return null;
  return cleaned.split(/\s+/)[0] ?? null;
}

function formatOrgType(orgType?: string | null): string {
  switch (orgType) {
    case "IN_HOUSE":
      return "In-House Legal";
    case "COURT":
      return "Court Team";
    case "LAW_FIRM":
    default:
      return "Law Firm";
  }
}

// ─── 1. Magic Link Sign-In ──────────────────────────────────────────────

export interface MagicLinkEmailParams {
  actionUrl: string;
  otpCode?: string;
  recipientEmail?: string;
  siteUrl: string;
}

export function renderMagicLinkEmail(
  params: MagicLinkEmailParams,
): RenderedEmail {
  const subject = "Sign in to Lawstack";
  const previewText = "Your secure one-click sign-in link for Lawstack.";

  const bodyHtml = [
    renderParagraph(
      "Use the secure link below to sign straight into your Lawstack litigation workspace—no password required.",
    ),
    renderPrimaryButton("Sign in to Lawstack", params.actionUrl, "brand"),
    hasOtpCode(params.otpCode)
      ? renderOtpCodeCard(
          params.otpCode!,
          "One-time sign-in code",
          "Valid for a single sign-in and expires automatically.",
        )
      : "",
    renderCalloutBanner(
      "This sign-in link is single-use and expires shortly. If you did not request access, you can safely ignore this email—your matters remain untouched.",
      "security",
    ),
    renderFallbackLink(params.actionUrl),
  ].join("");

  const textLines = [
    "Sign in to Lawstack",
    "",
    "Use this secure one-click link to sign into your Lawstack workspace:",
    params.actionUrl,
    ...(params.otpCode ? ["", `One-time code: ${params.otpCode}`] : []),
    "",
    "This link is single-use and expires shortly. If you didn't request it, you can ignore this email.",
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Magic Link",
      kicker: "Instant Access",
      headline: "Your Lawstack sign-in link is ready",
      subheadline: "One click brings you right back to your matters and drafts.",
      bodyHtml,
      footerNote: "Sent in response to a passwordless sign-in request.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 2. Confirm Account Signup ──────────────────────────────────────────

export interface ConfirmSignupEmailParams {
  actionUrl: string;
  otpCode?: string;
  fullName?: string | null;
  orgName?: string | null;
  recipientEmail?: string;
  siteUrl: string;
}

export function renderConfirmSignupEmail(
  params: ConfirmSignupEmailParams,
): RenderedEmail {
  const firstName = firstNameFrom(params.fullName);
  const greeting = firstName ? `Welcome, ${firstName}.` : "Welcome to Lawstack.";
  const orgPhrase = params.orgName?.trim()
    ? ` for ${params.orgName.trim()}`
    : "";
  const subject = "Confirm your Lawstack account";
  const previewText = `Verify your email to open your Lawstack workspace${orgPhrase}.`;

  const bodyHtml = [
    renderParagraph(
      `${greeting} Confirm your email address to activate your litigation workspace${orgPhrase} and keep every matter isolated to your team.`,
    ),
    renderPrimaryButton("Confirm email address", params.actionUrl, "navy"),
    hasOtpCode(params.otpCode)
      ? renderOtpCodeCard(
          params.otpCode!,
          "Verification code",
          "If prompted, enter this code to complete verification.",
        )
      : "",
    renderStepList([
      {
        title: "Setup jurisdiction & claims",
        description: "Open a matter and load element checklists tailored to your court.",
      },
      {
        title: "Build the evidentiary record",
        description: "Capture facts, timelines, exhibits, transcripts, and client intake.",
      },
      {
        title: "Stress-test & draft pleadings",
        description: "Map proof to each legal element and generate court-ready drafts.",
      },
    ]),
    renderFallbackLink(params.actionUrl),
  ].join("");

  const textLines = [
    `${greeting}`,
    "",
    `Confirm your email address to activate your Lawstack workspace${orgPhrase}:`,
    params.actionUrl,
    ...(params.otpCode ? ["", `Verification code: ${params.otpCode}`] : []),
    "",
    "Once verified, you can open matters, map facts to legal elements, and draft filings.",
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Account Setup",
      kicker: "Email Verification",
      headline: "Confirm your Lawstack workspace",
      subheadline: params.orgName?.trim()
        ? `Ready to activate ${params.orgName.trim()}`
        : "Verify your email to get started.",
      bodyHtml,
      footerNote: "If you did not create a Lawstack account, you can disregard this message.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 3. Reset Password ──────────────────────────────────────────────────

export interface ResetPasswordEmailParams {
  actionUrl: string;
  otpCode?: string;
  recipientEmail?: string;
  siteUrl: string;
}

export function renderResetPasswordEmail(
  params: ResetPasswordEmailParams,
): RenderedEmail {
  const subject = "Reset your Lawstack password";
  const previewText = "Use this secure link to choose a new Lawstack password.";

  const bodyHtml = [
    renderParagraph(
      "We received a request to reset the password on your Lawstack account. Select the button below to choose a new password.",
    ),
    renderPrimaryButton("Choose a new password", params.actionUrl, "navy"),
    hasOtpCode(params.otpCode)
      ? renderOtpCodeCard(
          params.otpCode!,
          "Password reset code",
          "For use only if prompted during password recovery.",
        )
      : "",
    renderCalloutBanner(
      "Did not request a password reset? No action is needed—your current password remains active and no changes have been made.",
      "security",
    ),
    renderFallbackLink(params.actionUrl),
  ].join("");

  const textLines = [
    "Reset your Lawstack password",
    "",
    "Choose a new password using this single-use link:",
    params.actionUrl,
    ...(params.otpCode ? ["", `Reset code: ${params.otpCode}`] : []),
    "",
    "If you didn't request a password reset, you can safely ignore this email.",
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Security",
      kicker: "Password Recovery",
      headline: "Reset your password",
      subheadline: "This single-use link takes you straight to password setup.",
      bodyHtml,
      footerNote: "Sent because a password reset was requested for your account.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 4. Workspace / User Invitation ─────────────────────────────────────

export interface InviteUserEmailParams {
  actionUrl: string;
  orgName?: string | null;
  inviterEmail?: string | null;
  roleLabel?: string | null;
  recipientEmail?: string;
  siteUrl: string;
}

export function renderInviteUserEmail(
  params: InviteUserEmailParams,
): RenderedEmail {
  const orgLabel = params.orgName?.trim() || "your team's Lawstack workspace";
  const subject = params.orgName?.trim()
    ? `You're invited to ${params.orgName.trim()} on Lawstack`
    : "You're invited to Lawstack";
  const previewText = `Accept your invitation to collaborate on matters in ${orgLabel}.`;

  const rows: DocketRow[] = [];
  if (params.orgName?.trim()) {
    rows.push({ label: "Workspace", value: params.orgName.trim() });
  }
  if (params.roleLabel?.trim()) {
    rows.push({ label: "Access Role", value: params.roleLabel.trim() });
  }
  if (params.inviterEmail?.trim()) {
    rows.push({ label: "Invited by", value: params.inviterEmail.trim() });
  }
  if (params.recipientEmail?.trim()) {
    rows.push({ label: "Account email", value: params.recipientEmail.trim() });
  }

  const bodyHtml = [
    renderParagraph(
      `You have been invited to join ${orgLabel} on Lawstack—the litigation workspace where teams connect facts, evidence, legal analysis, and draft pleadings.`,
    ),
    rows.length > 0 ? renderDocketSummaryCard("Invitation Details", rows) : "",
    renderPrimaryButton("Accept invitation", params.actionUrl, "brand"),
    renderFallbackLink(params.actionUrl),
  ].join("");

  const textLines = [
    subject,
    "",
    `Accept your invitation to join ${orgLabel}:`,
    params.actionUrl,
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Invitation",
      kicker: "Team Access",
      headline: "You're invited to Lawstack",
      subheadline: `Collaborate on matters and drafts inside ${orgLabel}.`,
      bodyHtml,
      footerNote: "If you were not expecting this invitation, you can ignore this email.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.orgName?.trim() || undefined,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 5. Confirm Email Change ────────────────────────────────────────────

export interface EmailChangeEmailParams {
  actionUrl: string;
  otpCode?: string;
  currentEmail?: string | null;
  newEmail?: string | null;
  recipientEmail?: string;
  siteUrl: string;
}

export function renderEmailChangeEmail(
  params: EmailChangeEmailParams,
): RenderedEmail {
  const subject = "Confirm your new Lawstack email";
  const previewText = "Verify this email address update to keep your Lawstack account secure.";

  const rows: DocketRow[] = [];
  if (params.currentEmail) {
    rows.push({ label: "Current email", value: params.currentEmail, mono: true });
  }
  if (params.newEmail) {
    rows.push({ label: "New email", value: params.newEmail, mono: true });
  }

  const bodyHtml = [
    renderParagraph(
      "We received a request to update the email address on your Lawstack account. Confirm the change below to complete the update.",
    ),
    rows.length > 0 ? renderDocketSummaryCard("Email Update", rows) : "",
    renderPrimaryButton("Confirm email update", params.actionUrl, "navy"),
    hasOtpCode(params.otpCode)
      ? renderOtpCodeCard(
          params.otpCode!,
          "Confirmation code",
          "Use this code if prompted during email verification.",
        )
      : "",
    renderCalloutBanner(
      "If you did not request this email change, ignore this message and review your account password.",
      "security",
    ),
    renderFallbackLink(params.actionUrl),
  ].join("");

  const textLines = [
    "Confirm your new Lawstack email",
    "",
    ...(params.currentEmail ? [`Current email: ${params.currentEmail}`] : []),
    ...(params.newEmail ? [`New email: ${params.newEmail}`] : []),
    "",
    "Confirm this update:",
    params.actionUrl,
    ...(params.otpCode ? ["", `Confirmation code: ${params.otpCode}`] : []),
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Security",
      kicker: "Account Settings",
      headline: "Confirm your email address update",
      subheadline: "Verify this change so sign-in links go to the right inbox.",
      bodyHtml,
      footerNote: "Sent to protect your Lawstack account credentials.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 6. Reauthentication / Security Code ────────────────────────────────

export interface ReauthenticationEmailParams {
  otpCode: string;
  recipientEmail?: string;
  siteUrl: string;
}

export function renderReauthenticationEmail(
  params: ReauthenticationEmailParams,
): RenderedEmail {
  const subject = `Your Lawstack verification code: ${params.otpCode}`;
  const previewText = `Enter code ${params.otpCode} to confirm your identity in Lawstack.`;

  const bodyHtml = [
    renderParagraph(
      "Enter the one-time security code below to verify your identity and complete your requested action in Lawstack.",
    ),
    renderOtpCodeCard(
      params.otpCode,
      "Security verification code",
      "Do not share this code with anyone. Lawstack staff will never ask for it.",
    ),
    renderCalloutBanner(
      "If you did not trigger this verification prompt, please update your password immediately.",
      "security",
    ),
  ].join("");

  const textLines = [
    "Your Lawstack verification code",
    "",
    `Code: ${params.otpCode}`,
    "",
    "Do not share this code with anyone. If you didn't request it, update your password.",
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Security Code",
      kicker: "Identity Check",
      headline: "Confirm it's you",
      subheadline: "Use this one-time code to continue your sensitive account action.",
      bodyHtml,
      footerNote: "This verification code expires automatically after a short window.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 7. Welcome Email (Workspace Provisioned) ───────────────────────────

export interface WelcomeEmailParams {
  orgName: string;
  orgType?: string | null;
  fullName?: string | null;
  recipientEmail: string;
  siteUrl: string;
}

export function renderWelcomeEmail(params: WelcomeEmailParams): RenderedEmail {
  const firstName = firstNameFrom(params.fullName);
  const cleanSiteUrl = params.siteUrl.replace(/\/$/, "");
  const dashboardUrl = `${cleanSiteUrl}/dashboard`;
  const subject = `Welcome to Lawstack — ${params.orgName} is ready`;
  const previewText = `Your ${formatOrgType(params.orgType).toLowerCase()} workspace for ${params.orgName} is live.`;

  const bodyHtml = [
    renderParagraph(
      `${firstName ? `Hi ${firstName}, your` : "Your"} workspace for ${params.orgName} is provisioned and isolated to your organization. Everything is ready for your first matter.`,
    ),
    renderDocketSummaryCard("Workspace Profile", [
      { label: "Organization", value: params.orgName },
      { label: "Workspace type", value: formatOrgType(params.orgType) },
      { label: "Owner email", value: params.recipientEmail, mono: true },
    ]),
    renderStepList([
      {
        title: "Open your first matter",
        description: "Set jurisdiction, court type, and legal claims—or load the sample case to tour the workflow.",
      },
      {
        title: "Share a client intake link",
        description: "Let clients describe their facts and timeline in plain language without needing a login.",
      },
      {
        title: "Analyze & draft with citations",
        description: "Map every fact to legal elements, check dismissal risk, and export court-ready drafts.",
      },
    ]),
    renderPrimaryButton("Open your workspace", dashboardUrl, "navy"),
    renderCalloutBanner(
      "Reminder: Lawstack structures facts and drafts pleadings to accelerate litigation work; all legal outputs require attorney review before filing.",
      "info",
    ),
  ].join("");

  const textLines = [
    `Welcome to Lawstack — ${params.orgName} is ready`,
    "",
    `Your workspace (${formatOrgType(params.orgType)}) is live.`,
    "",
    "Next steps:",
    "1. Open your first matter or load an example case",
    "2. Share a client intake link or upload evidence and transcripts",
    "3. Run element analysis and draft filings backed by the record",
    "",
    `Open workspace: ${dashboardUrl}`,
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Workspace Ready",
      kicker: "Welcome to Lawstack",
      headline: `${params.orgName} is ready for intake`,
      subheadline: "Facts first. Filings that hold up.",
      bodyHtml,
      footerNote: "You are receiving this because you created a Lawstack workspace.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.orgName,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 8. Client Intake Invitation ────────────────────────────────────────

export interface ClientIntakeInviteEmailParams {
  firmName: string;
  intakeUrl: string;
  clientName?: string | null;
  caseTitle?: string | null;
  /** e.g. "Witness" — shown in the email when the intake is not for the client. */
  intakeKindLabel?: string | null;
  attorneyEmail?: string | null;
  expiresAt?: string | null;
  voicePhoneNumber?: string | null;
  voicePin?: string | null;
  purpose?: "intake" | "document_upload";
  recipientEmail: string;
  siteUrl: string;
}

export function renderClientIntakeInviteEmail(
  params: ClientIntakeInviteEmailParams,
): RenderedEmail {
  const firstName = firstNameFrom(params.clientName);
  const isDocumentUpload = params.purpose === "document_upload";
  const subject = isDocumentUpload
    ? params.caseTitle?.trim()
      ? `Upload documents for ${params.caseTitle.trim()} — ${params.firmName}`
      : `${params.firmName} requested documents for your matter`
    : `${params.firmName} invited you to complete your case intake`;
  const previewText = isDocumentUpload
    ? `Use your existing intake link to upload documents securely to ${params.firmName}—no new intake or login required.`
    : `Share your story securely with ${params.firmName}—no account or password required.`;

  const detailsRows: DocketRow[] = [
    { label: "Legal team", value: params.firmName },
  ];
  if (params.caseTitle?.trim()) {
    detailsRows.push({ label: "Matter", value: params.caseTitle.trim() });
  }
  if (params.intakeKindLabel?.trim()) {
    detailsRows.push({ label: "Intake for", value: params.intakeKindLabel.trim() });
  }
  if (params.attorneyEmail?.trim()) {
    detailsRows.push({ label: "Contact", value: params.attorneyEmail.trim() });
  }
  if (params.expiresAt?.trim()) {
    detailsRows.push({ label: "Link expires", value: params.expiresAt.trim() });
  }

  const voiceSection =
    !isDocumentUpload && params.voicePhoneNumber && params.voicePin
      ? renderOtpCodeCard(
          params.voicePin,
          `Prefer phone intake? Call ${params.voicePhoneNumber}`,
          "Enter this 6-digit intake code when prompted on the call.",
        )
      : "";

  const bodyHtml = isDocumentUpload
    ? [
        renderParagraph(
          `${firstName ? `Hi ${firstName}, ` : ""}${params.firmName} is ready for your supporting documents. Your intake has already been submitted—use the same private link below to upload files directly to your matter without starting a new intake.`,
        ),
        renderDocketSummaryCard("Upload Details", detailsRows),
        renderStepList([
          {
            title: "No new intake or login needed",
            description:
              "This reuses your submitted intake link—open it on your phone or computer with no password required. Reopening it later asks for a one-time code we email to you.",
          },
          {
            title: "Add files anytime",
            description:
              "Upload PDFs, photos, contracts, receipts, or other supporting files up to 50 MB each.",
          },
          {
            title: "Attached directly to your matter",
            description: `Every file you upload goes straight to ${params.firmName} inside your existing matter record.`,
          },
        ]),
        renderPrimaryButton("Upload documents", params.intakeUrl, "brand"),
        renderCalloutBanner(
          `This private upload link reuses your submitted intake with ${params.firmName}. You can bookmark it and return whenever you have additional documents to share.`,
          "info",
        ),
        renderFallbackLink(
          params.intakeUrl,
          "If the button doesn't open, paste your private upload link into a browser:",
        ),
      ].join("")
    : [
        renderParagraph(
          `${firstName ? `Hi ${firstName}, ` : ""}${params.firmName} has sent you a private intake link so you can share the key facts, dates, and people involved in your matter at your own pace.`,
        ),
        renderDocketSummaryCard("Intake Overview", detailsRows),
        renderStepList([
          {
            title: "No login needed",
            description:
              "Open your private link on your phone or computer—no account or password required. If you close the page and return later, we email you a one-time code to confirm it's you.",
          },
          {
            title: "Explain in your own words",
            description: "Answer guided follow-up questions about what happened, key dates, and witnesses.",
          },
          {
            title: "Sent straight to your legal team",
            description: `${params.firmName} receives an organized summary so they can review your matter quickly.`,
          },
        ]),
        renderPrimaryButton("Begin case intake", params.intakeUrl, "brand"),
        voiceSection,
        renderCalloutBanner(
          `This private link was created specifically for you by ${params.firmName}. Completing intake shares your facts with the firm for review and does not by itself create an attorney-client relationship.`,
          "info",
        ),
        renderFallbackLink(
          params.intakeUrl,
          "If the button doesn't open, paste your private intake link into a browser:",
        ),
      ].join("");

  const textLines = isDocumentUpload
    ? [
        subject,
        "",
        `${firstName ? `Hi ${firstName}, ` : ""}Your intake with ${params.firmName} has already been submitted. Use the same private link below to upload supporting documents directly to your matter (no new intake or login required):`,
        ...(params.caseTitle?.trim() ? ["", `Matter: ${params.caseTitle.trim()}`] : []),
        ...(params.expiresAt?.trim() ? [`Link expires: ${params.expiresAt.trim()}`] : []),
        "",
        `Upload documents: ${params.intakeUrl}`,
        "",
        `Powered by Lawstack on behalf of ${params.firmName}.`,
      ]
    : [
        subject,
        "",
        `${firstName ? `Hi ${firstName}, ` : ""}${params.firmName} invited you to share the facts of your matter through a secure intake link (no login required).`,
        ...(params.caseTitle?.trim() ? ["", `Matter: ${params.caseTitle.trim()}`] : []),
        ...(params.intakeKindLabel?.trim()
          ? [`Intake for: ${params.intakeKindLabel.trim()}`]
          : []),
        ...(params.expiresAt?.trim() ? [`Link expires: ${params.expiresAt.trim()}`] : []),
        "",
        `Begin intake: ${params.intakeUrl}`,
        "If you close the page and return later, we will email you a one-time code to confirm it's you.",
        ...(params.voicePhoneNumber && params.voicePin
          ? [
              "",
              `Prefer to call? Dial ${params.voicePhoneNumber} and enter code ${params.voicePin}.`,
            ]
          : []),
        "",
        `Powered by Lawstack on behalf of ${params.firmName}.`,
      ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: isDocumentUpload ? "Document Upload" : "Client Intake",
      kicker: isDocumentUpload ? "Existing Intake Link" : "Private Intake Link",
      headline: isDocumentUpload
        ? "Upload documents to your matter"
        : "Share your case facts securely",
      subheadline: isDocumentUpload
        ? `Reuse your submitted intake link with ${params.firmName} — no new intake needed.`
        : `Prepared for you by ${params.firmName} — no account needed.`,
      bodyHtml,
      footerNote: `Sent on behalf of ${params.firmName} via Lawstack.`,
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.firmName,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 8b. Public Intake Continuation Link (30-Day Window) ────────────────

export interface PublicIntakeLinkEmailParams {
  firmName: string;
  intakeUrl: string;
  clientName?: string | null;
  expiresAt: string;
  voicePhoneNumber?: string | null;
  voicePin?: string | null;
  recipientEmail: string;
  siteUrl: string;
}

export function renderPublicIntakeLinkEmail(
  params: PublicIntakeLinkEmailParams,
): RenderedEmail {
  const firstName = firstNameFrom(params.clientName);
  const subject = `Your intake link for ${params.firmName} (30 days to complete)`;
  const previewText = `Return anytime over the next 30 days to complete and submit your intake for ${params.firmName}.`;

  const detailsRows: DocketRow[] = [
    { label: "Legal team", value: params.firmName },
    { label: "Complete by", value: `${params.expiresAt} (30 days)` },
    { label: "Submission status", value: "Draft — not yet sent to firm" },
  ];

  const voiceSection =
    params.voicePhoneNumber && params.voicePin
      ? renderOtpCodeCard(
          params.voicePin,
          `Prefer phone intake? Call ${params.voicePhoneNumber}`,
          "Enter this 6-digit intake code when prompted on the call.",
        )
      : "";

  const bodyHtml = [
    renderParagraph(
      `${firstName ? `Hi ${firstName}, ` : ""}here is your private intake link for ${params.firmName}. You can return to it anytime over the next 30 days to finish sharing your details at your own pace—no account or password required.`,
    ),
    renderDocketSummaryCard("Public Intake Link", detailsRows),
    renderStepList([
      {
        title: "30 days to complete",
        description: `Bookmark this email and resume on your phone or computer anytime before ${params.expiresAt}. If you close the page and return later, we email you a one-time code to confirm it's you.`,
      },
      {
        title: "Only shared once complete",
        description: `${params.firmName} will not receive an intake until you finish answering the intake questions and submit all details.`,
      },
      {
        title: "Reminder 7 days before deletion",
        description:
          "If you haven't finished, we will email you 7 days before expiration to let you know your intake link and details will be deleted—you can choose to submit or not.",
      },
    ]),
    renderPrimaryButton("Continue your intake", params.intakeUrl, "brand"),
    voiceSection,
    renderCalloutBanner(
      `If you do not complete and submit your intake by ${params.expiresAt}, your intake link and saved details will be automatically deleted. Starting an intake does not create an attorney-client relationship.`,
      "info",
    ),
    renderFallbackLink(
      params.intakeUrl,
      "If the button doesn't open, paste your private intake link into a browser:",
    ),
  ].join("");

  const textLines = [
    subject,
    "",
    `${firstName ? `Hi ${firstName}, ` : ""}here is your private intake link for ${params.firmName}.`,
    `You have 30 days (until ${params.expiresAt}) to complete and submit your intake.`,
    "",
    `Continue your intake: ${params.intakeUrl}`,
    "If you close the page and return later, we will email you a one-time code to confirm it's you.",
    ...(params.voicePhoneNumber && params.voicePin
      ? [
          "",
          `Prefer to call? Dial ${params.voicePhoneNumber} and enter code ${params.voicePin}.`,
        ]
      : []),
    "",
    `${params.firmName} will not receive an intake until you finish and submit all details.`,
    `If you haven't finished, we'll email you 7 days before ${params.expiresAt} to let you know your intake link and details will be deleted—you can submit or choose not to proceed.`,
    "",
    `Powered by Lawstack on behalf of ${params.firmName}.`,
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Public Intake",
      kicker: "30-Day Private Link",
      headline: "Your intake link is ready",
      subheadline: `Complete at your own pace over the next 30 days for ${params.firmName}.`,
      bodyHtml,
      footerNote: `Sent because you started a public intake for ${params.firmName} via Lawstack.`,
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.firmName,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 8c. Public Intake 7-Day Deletion Warning ───────────────────────────

export interface PublicIntakeExpiryWarningEmailParams {
  firmName: string;
  intakeUrl: string;
  clientName?: string | null;
  deletionDate: string;
  daysRemaining: number;
  recipientEmail: string;
  siteUrl: string;
}

export function renderPublicIntakeExpiryWarningEmail(
  params: PublicIntakeExpiryWarningEmailParams,
): RenderedEmail {
  const firstName = firstNameFrom(params.clientName);
  const days = Math.max(1, Math.round(params.daysRemaining));
  const daysLabel = days === 1 ? "1 day" : `${days} days`;
  const subject = `Reminder: Your intake link and details for ${params.firmName} will be deleted in ${daysLabel}`;
  const previewText = `Your intake link and details will be deleted on ${params.deletionDate} unless you submit them.`;

  const detailsRows: DocketRow[] = [
    { label: "Legal team", value: params.firmName },
    { label: "Scheduled deletion", value: `${params.deletionDate} (in ${daysLabel})` },
    { label: "Current status", value: "Unfinished — not sent to firm" },
  ];

  const bodyHtml = [
    renderParagraph(
      `${firstName ? `Hi ${firstName}, ` : ""}your intake link and details for ${params.firmName} will be deleted on ${params.deletionDate} (in ${daysLabel}) if your intake is not completed and submitted.`,
    ),
    renderDocketSummaryCard("Scheduled Deletion Notice", detailsRows),
    renderStepList([
      {
        title: "Want to submit to the firm?",
        description: `Open your private link below to finish sharing your details before ${params.deletionDate}. ${params.firmName} only receives your intake once all details are submitted.`,
      },
      {
        title: "Decided not to submit?",
        description: `No action is needed. Your intake link and all saved details will be permanently deleted automatically on ${params.deletionDate}, and nothing will be sent to ${params.firmName}.`,
      },
    ]),
    renderPrimaryButton("Complete and submit intake", params.intakeUrl, "brand"),
    renderCalloutBanner(
      `Notice: Your intake link and details will be deleted permanently on ${params.deletionDate} if you choose not to submit.`,
      "security",
    ),
    renderFallbackLink(
      params.intakeUrl,
      "If the button doesn't open, paste your private intake link into a browser:",
    ),
  ].join("");

  const textLines = [
    subject,
    "",
    `${firstName ? `Hi ${firstName}, ` : ""}your intake link and details for ${params.firmName} will be deleted on ${params.deletionDate} (in ${daysLabel}) unless you complete and submit your intake.`,
    "",
    `Complete and submit intake: ${params.intakeUrl}`,
    "",
    `If you choose not to submit, no action is needed—your intake link and details will be permanently deleted automatically on ${params.deletionDate}, and ${params.firmName} will not receive your draft.`,
    "",
    `Powered by Lawstack on behalf of ${params.firmName}.`,
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Deletion Notice",
      kicker: "7-Day Reminder",
      headline: "Your intake link and details will be deleted",
      subheadline: `Complete and submit before ${params.deletionDate}, or ignore this email to let your draft be deleted.`,
      bodyHtml,
      footerNote: `Automated 7-day reminder for your unfinished public intake with ${params.firmName} via Lawstack.`,
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.firmName,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 8d. Intake Access Code (reopen a locked intake) ─────────────────────

export interface IntakeAccessCodeEmailParams {
  firmName: string;
  code: string;
  /** Minutes the code stays valid. */
  expiresMinutes: number;
  recipientEmail: string;
  siteUrl: string;
}

export function renderIntakeAccessCodeEmail(
  params: IntakeAccessCodeEmailParams,
): RenderedEmail {
  const subject = `Your security code to open your intake for ${params.firmName}`;
  const previewText = `Enter this one-time code to open your intake for ${params.firmName}.`;
  const expiresLabel =
    params.expiresMinutes === 1 ? "1 minute" : `${params.expiresMinutes} minutes`;

  const codeCard = renderOtpCodeCard(
    params.code,
    "Intake security code",
    `This code works once and expires in ${expiresLabel}.`,
  );

  const bodyHtml = [
    renderParagraph(
      `Someone is opening your intake for ${params.firmName} in a new browser tab. Enter the code below on that page to confirm it's you.`,
    ),
    codeCard,
    renderCalloutBanner(
      `If you are not opening your intake right now, you can ignore this email. Your intake cannot be opened without this code. Never share it with anyone.`,
      "security",
    ),
  ].join("");

  const textLines = [
    subject,
    "",
    `Someone is opening your intake for ${params.firmName} in a new browser tab. Enter this one-time code on that page to confirm it's you:`,
    "",
    `Code: ${params.code}`,
    "",
    `This code works once and expires in ${expiresLabel}.`,
    "",
    `If you are not opening your intake right now, ignore this email. Never share this code with anyone.`,
    "",
    `Powered by Lawstack on behalf of ${params.firmName}.`,
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Client Intake",
      kicker: "One-Time Security Code",
      headline: "Confirm it's you to open your intake",
      subheadline: `Use this code to reopen your intake for ${params.firmName}.`,
      bodyHtml,
      footerNote: `Sent because your intake for ${params.firmName} was reopened via Lawstack.`,
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.firmName,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 9. Client Intake Completed (Attorney Notification) ───────────────────

export interface ClientIntakeCompletedEmailParams {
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
  recipientEmail: string;
  siteUrl: string;
}

export function renderClientIntakeCompletedEmail(
  params: ClientIntakeCompletedEmailParams,
): RenderedEmail {
  const cleanSiteUrl = params.siteUrl.replace(/\/$/, "");
  const caseUrl = `${cleanSiteUrl}/cases/${encodeURIComponent(params.caseId)}/facts`;
  const subject = `Client intake submitted: ${params.caseTitle}`;
  const previewText = `${params.factsCount} facts, ${params.timelineCount} timeline events, and ${params.witnessesCount} witnesses are ready to review.`;

  const displayClientName = params.clientName?.trim() || params.clientLabel?.trim() || "";
  const summaryRows: DocketRow[] = [
    { label: "Matter", value: params.caseTitle },
    ...(displayClientName
      ? [{ label: "Client", value: displayClientName }]
      : []),
    ...(params.clientEmail?.trim()
      ? [{ label: "Client email", value: params.clientEmail.trim() }]
      : []),
    ...(params.clientPhone?.trim()
      ? [{ label: "Client phone", value: params.clientPhone.trim(), mono: true }]
      : []),
    { label: "Facts extracted", value: String(params.factsCount), mono: true },
    { label: "Timeline events", value: String(params.timelineCount), mono: true },
    { label: "Witnesses", value: String(params.witnessesCount), mono: true },
    { label: "Damages items", value: String(params.damagesCount), mono: true },
  ];

  const bodyHtml = [
    renderParagraph(
      `Your client has finished their guided intake session. The structured record has been saved to ${params.caseTitle} and is ready for attorney review and element analysis.`,
    ),
    renderDocketSummaryCard("Extracted Case Record", summaryRows),
    renderBulletList(
      "Evidence flagged to collect",
      params.evidenceRequests.slice(0, 6),
    ),
    renderPrimaryButton("Review matter record", caseUrl, "navy"),
    renderCalloutBanner(
      "Next step: review the extracted facts, upload any supporting exhibits, and run legal element analysis.",
      "success",
    ),
  ].join("");

  const textLines = [
    subject,
    "",
    `Your client completed intake for "${params.caseTitle}".`,
    ...(displayClientName ? [`Client: ${displayClientName}`] : []),
    ...(params.clientEmail?.trim() ? [`Email: ${params.clientEmail.trim()}`] : []),
    ...(params.clientPhone?.trim() ? [`Phone: ${params.clientPhone.trim()}`] : []),
    `Facts: ${params.factsCount} | Timeline: ${params.timelineCount} | Witnesses: ${params.witnessesCount} | Damages: ${params.damagesCount}`,
    ...(params.evidenceRequests.length > 0
      ? [
          "",
          "Evidence flagged to collect:",
          ...params.evidenceRequests.slice(0, 6).map((item) => `- ${item}`),
        ]
      : []),
    "",
    `Open matter record: ${caseUrl}`,
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Intake Ready",
      kicker: "Client Submission",
      headline: "New client intake is ready to review",
      subheadline: params.caseTitle,
      bodyHtml,
      footerNote: "Sent automatically when a client completes a Lawstack intake link.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.firmName?.trim() || undefined,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 10. Matter Task Assigned ───────────────────────────────────────────

export interface TaskAssignedEmailParams {
  caseId: string;
  caseTitle: string;
  taskTitle: string;
  taskDescription?: string | null;
  claimElement?: string | null;
  dueDate?: string | null;
  assignedByEmail: string;
  recipientEmail: string;
  firmName?: string | null;
  siteUrl: string;
}

export function renderTaskAssignedEmail(
  params: TaskAssignedEmailParams,
): RenderedEmail {
  const cleanSiteUrl = params.siteUrl.replace(/\/$/, "");
  const caseUrl = `${cleanSiteUrl}/cases/${encodeURIComponent(params.caseId)}/facts`;
  const subject = `Task assigned on ${params.caseTitle}: ${params.taskTitle}`;
  const previewText = `${params.assignedByEmail} assigned you "${params.taskTitle}" on ${params.caseTitle}.`;

  const rows: DocketRow[] = [
    { label: "Matter", value: params.caseTitle },
    { label: "Task", value: params.taskTitle },
    ...(params.claimElement?.trim()
      ? [{ label: "Legal element", value: params.claimElement.trim() }]
      : []),
    ...(params.dueDate?.trim()
      ? [{ label: "Due date", value: params.dueDate.trim() }]
      : []),
    { label: "Assigned by", value: params.assignedByEmail },
  ];

  const bodyHtml = [
    renderParagraph(
      `A new matter task has been assigned to you on ${params.caseTitle}.`,
    ),
    renderDocketSummaryCard("Task Assignment", rows),
    params.taskDescription?.trim()
      ? renderCalloutBanner(params.taskDescription.trim(), "info")
      : "",
    renderPrimaryButton("Open matter workspace", caseUrl, "navy"),
  ].join("");

  const textLines = [
    subject,
    "",
    `Matter: ${params.caseTitle}`,
    `Task: ${params.taskTitle}`,
    ...(params.claimElement?.trim()
      ? [`Legal element: ${params.claimElement.trim()}`]
      : []),
    ...(params.dueDate?.trim() ? [`Due date: ${params.dueDate.trim()}`] : []),
    `Assigned by: ${params.assignedByEmail}`,
    ...(params.taskDescription?.trim()
      ? ["", `Notes: ${params.taskDescription.trim()}`]
      : []),
    "",
    `Open matter: ${caseUrl}`,
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Matter Task",
      kicker: "Collaboration",
      headline: "You have a new matter task",
      subheadline: params.taskTitle,
      bodyHtml,
      footerNote: "Sent when a teammate assigns a task inside Lawstack.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.firmName?.trim() || undefined,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 11. Draft comment @mention ─────────────────────────────────────────

export interface DraftCommentMentionEmailParams {
  caseId: string;
  caseTitle: string;
  draftTitle: string;
  sectionLabel?: string | null;
  commentExcerpt: string;
  authorEmail: string;
  recipientEmail: string;
  firmName?: string | null;
  siteUrl: string;
}

export function renderDraftCommentMentionEmail(
  params: DraftCommentMentionEmailParams,
): RenderedEmail {
  const cleanSiteUrl = params.siteUrl.replace(/\/$/, "");
  const reviewUrl = `${cleanSiteUrl}/cases/${encodeURIComponent(params.caseId)}/review`;
  const sectionBit = params.sectionLabel?.trim()
    ? ` on “${params.sectionLabel.trim()}”`
    : "";
  const subject = `${params.authorEmail} mentioned you on ${params.draftTitle}`;
  const previewText = `New draft comment${sectionBit} on ${params.caseTitle}.`;

  const rows: DocketRow[] = [
    { label: "Matter", value: params.caseTitle },
    { label: "Draft", value: params.draftTitle },
    ...(params.sectionLabel?.trim()
      ? [{ label: "Section", value: params.sectionLabel.trim() }]
      : []),
    { label: "From", value: params.authorEmail },
  ];

  const bodyHtml = [
    renderParagraph(
      `You were tagged in a review comment${sectionBit} on ${params.draftTitle}.`,
    ),
    renderDocketSummaryCard("Draft Comment", rows),
    renderQuotedExcerpt(params.commentExcerpt),
    renderPrimaryButton("Open draft review", reviewUrl, "navy"),
  ].join("");

  const textLines = [
    subject,
    "",
    `Matter: ${params.caseTitle}`,
    `Draft: ${params.draftTitle}`,
    ...(params.sectionLabel?.trim()
      ? [`Section: ${params.sectionLabel.trim()}`]
      : []),
    `From: ${params.authorEmail}`,
    "",
    params.commentExcerpt.trim(),
    "",
    `Open review: ${reviewUrl}`,
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject,
    previewText,
    html: renderEmailLayout({
      previewText,
      badge: "Draft Review",
      kicker: "Collaboration",
      headline: "You were mentioned on a draft",
      subheadline: params.draftTitle,
      bodyHtml,
      footerNote: "Sent when a teammate @mentions you in a draft comment.",
      recipientEmail: params.recipientEmail,
      siteUrl: params.siteUrl,
      partnerLabel: params.firmName?.trim() || undefined,
    }),
    text: textLines.join("\n"),
  };
}

// ─── 12. Supabase security notification emails ────────────────────────────

const SECURITY_NOTICE_COPY: Record<
  SecurityNoticeActionType,
  { subject: string; headline: string; body: string }
> = {
  password_changed_notification: {
    subject: "Your Lawstack password was changed",
    headline: "Your password was updated",
    body: "This is a confirmation that the password on your Lawstack account was recently changed.",
  },
  email_changed_notification: {
    subject: "Your Lawstack email address was changed",
    headline: "Your sign-in email was updated",
    body: "This is a confirmation that the email address associated with your Lawstack account was updated.",
  },
  phone_changed_notification: {
    subject: "Your Lawstack phone number was changed",
    headline: "Your phone number was updated",
    body: "This is a confirmation that the phone number on your Lawstack account was updated.",
  },
  mfa_factor_enrolled_notification: {
    subject: "Multi-factor authentication enabled on Lawstack",
    headline: "Multi-factor authentication enabled",
    body: "A new multi-factor authentication method was enrolled on your Lawstack account.",
  },
  mfa_factor_unenrolled_notification: {
    subject: "Multi-factor authentication updated on Lawstack",
    headline: "Multi-factor authentication removed",
    body: "A multi-factor authentication method was removed from your Lawstack account.",
  },
};

export interface SecurityNoticeEmailParams {
  actionType: SecurityNoticeActionType | string;
  recipientEmail?: string;
  siteUrl: string;
}

export function renderSecurityNoticeEmail(
  params: SecurityNoticeEmailParams,
): RenderedEmail {
  const cleanSiteUrl = params.siteUrl.replace(/\/$/, "");
  const recoveryUrl = `${cleanSiteUrl}/forgot-password`;
  const info =
    SECURITY_NOTICE_COPY[params.actionType as SecurityNoticeActionType] ?? {
      subject: "Security notice for your Lawstack account",
      headline: "Account security update",
      body: "A security-related update was made to your Lawstack account.",
    };

  const bodyHtml = [
    renderParagraph(info.body),
    renderPrimaryButton("Reset your password", recoveryUrl, "navy"),
    renderCalloutBanner(
      "If you did not make this change, reset your password immediately and contact your workspace administrator.",
      "security",
    ),
  ].join("");

  const textLines = [
    info.subject,
    "",
    info.body,
    "",
    `If you did not make this change, reset your password immediately: ${recoveryUrl}`,
    "",
    "Lawstack · Facts first. Filings that hold up.",
  ];

  return {
    subject: info.subject,
    previewText: info.body,
    html: renderEmailLayout({
      previewText: info.body,
      badge: "Security Notice",
      kicker: "Account Activity",
      headline: info.headline,
      bodyHtml,
      footerNote: "Automated security alert from Lawstack.",
      recipientEmail: params.recipientEmail,
      siteUrl: cleanSiteUrl,
    }),
    text: textLines.join("\n"),
  };
}

// ─── Sample Preview Helper (for /admin/emails & test sends) ─────────────

export function renderSampleEmail(
  templateId: EmailTemplateId,
  siteUrl: string,
  recipientEmail = "attorney@smithlaw.com",
): RenderedEmail {
  const base = siteUrl.replace(/\/$/, "");
  switch (templateId) {
    case "magic_link":
      return renderMagicLinkEmail({
        actionUrl: `${base}/auth/callback?token_hash=sample_preview_token&type=magiclink&next=%2Fdashboard`,
        otpCode: "482916",
        recipientEmail,
        siteUrl: base,
      });
    case "confirm_signup":
      return renderConfirmSignupEmail({
        actionUrl: `${base}/auth/callback?token_hash=sample_preview_token&type=signup&next=%2Fdashboard`,
        otpCode: "739104",
        fullName: "Jordan Vance",
        orgName: "Vance & Mercer LLP",
        recipientEmail,
        siteUrl: base,
      });
    case "reset_password":
      return renderResetPasswordEmail({
        actionUrl: `${base}/auth/callback?token_hash=sample_preview_token&type=recovery&next=%2Fauth%2Fupdate-password`,
        otpCode: "615820",
        recipientEmail,
        siteUrl: base,
      });
    case "invite_user":
      return renderInviteUserEmail({
        actionUrl: `${base}/auth/callback?token_hash=sample_preview_token&type=invite&next=%2Fdashboard`,
        orgName: "Vance & Mercer LLP",
        inviterEmail: "partner@vancemercer.com",
        roleLabel: "End User · Lawyer",
        recipientEmail,
        siteUrl: base,
      });
    case "email_change":
      return renderEmailChangeEmail({
        actionUrl: `${base}/auth/callback?token_hash=sample_preview_token&type=email_change&next=%2Fsettings`,
        otpCode: "294058",
        currentEmail: "j.vance@oldfirm.com",
        newEmail: recipientEmail,
        recipientEmail,
        siteUrl: base,
      });
    case "reauthentication":
      return renderReauthenticationEmail({
        otpCode: "904182",
        recipientEmail,
        siteUrl: base,
      });
    case "welcome":
      return renderWelcomeEmail({
        orgName: "Vance & Mercer LLP",
        orgType: "LAW_FIRM",
        fullName: "Jordan Vance",
        recipientEmail,
        siteUrl: base,
      });
    case "client_intake_invite":
      return renderClientIntakeInviteEmail({
        firmName: "Vance & Mercer LLP",
        intakeUrl: `${base}/intake/sample-private-link-token`,
        clientName: "Elena Morales",
        caseTitle: "Morales v. Pacific Logistics Inc.",
        attorneyEmail: "intake@vancemercer.com",
        expiresAt: "Jan 24, 2027",
        voicePhoneNumber: "+1 (415) 555-0192",
        voicePin: "847291",
        recipientEmail,
        siteUrl: base,
      });
    case "public_intake_link":
      return renderPublicIntakeLinkEmail({
        firmName: "Vance & Mercer LLP",
        intakeUrl: `${base}/intake/sample-public-intake-token`,
        clientName: "Elena Morales",
        expiresAt: "Jan 30, 2027",
        voicePhoneNumber: "+1 (415) 555-0192",
        voicePin: "847291",
        recipientEmail,
        siteUrl: base,
      });
    case "public_intake_expiry_warning":
      return renderPublicIntakeExpiryWarningEmail({
        firmName: "Vance & Mercer LLP",
        intakeUrl: `${base}/intake/sample-public-intake-token`,
        clientName: "Elena Morales",
        deletionDate: "Jan 30, 2027",
        daysRemaining: 7,
        recipientEmail,
        siteUrl: base,
      });
    case "intake_access_code":
      return renderIntakeAccessCodeEmail({
        firmName: "Vance & Mercer LLP",
        code: "847291",
        expiresMinutes: 10,
        recipientEmail,
        siteUrl: base,
      });
    case "client_intake_completed":
      return renderClientIntakeCompletedEmail({
        caseId: "sample-case-id",
        caseTitle: "Morales v. Pacific Logistics Inc.",
        clientLabel: "Elena Morales",
        firmName: "Vance & Mercer LLP",
        factsCount: 14,
        timelineCount: 8,
        witnessesCount: 3,
        damagesCount: 4,
        evidenceRequests: [
          "Signed delivery contract and addendum (March 2026)",
          "Emergency room billing summary and discharge notes",
          "Email thread with operations supervisor confirming notice",
        ],
        recipientEmail,
        siteUrl: base,
      });
    case "task_assigned":
      return renderTaskAssignedEmail({
        caseId: "sample-case-id",
        caseTitle: "Morales v. Pacific Logistics Inc.",
        taskTitle: "Obtain certified medical billing records for causation",
        taskDescription:
          "Please request the itemized ER ledger and confirm dates match Timeline Event #4 before we lock the Rule 12(b)(6) check.",
        claimElement: "Causation & Actual Damages",
        dueDate: "Jan 5, 2027",
        assignedByEmail: "partner@vancemercer.com",
        recipientEmail,
        firmName: "Vance & Mercer LLP",
        siteUrl: base,
      });
    case "draft_comment_mention":
      return renderDraftCommentMentionEmail({
        caseId: "sample-case-id",
        caseTitle: "Morales v. Pacific Logistics Inc.",
        draftTitle: "Complaint — Morales v. Pacific Logistics Inc.",
        sectionLabel: "Factual Allegations",
        commentExcerpt:
          "@associate@vancemercer.com please confirm the delivery timestamp matches Exhibit 3 before we finalize paragraph 14.",
        authorEmail: "partner@vancemercer.com",
        recipientEmail,
        firmName: "Vance & Mercer LLP",
        siteUrl: base,
      });
    case "security_notice":
      return renderSecurityNoticeEmail({
        actionType: "password_changed_notification",
        recipientEmail,
        siteUrl: base,
      });
  }
}
