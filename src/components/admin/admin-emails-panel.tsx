"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Code2,
  Copy,
  FileText,
  Loader2,
  Mail,
  Monitor,
  Send,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScopeBadge } from "@/components/settings/scope-badge";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import type { EmailConfigStatus } from "@/lib/email/config";
import type { EmailTemplateId, EmailTemplateMeta } from "@/lib/email/templates";
import { cn } from "@/lib/utils";

export interface PreviewEmailRecord {
  meta: EmailTemplateMeta;
  subject: string;
  previewText: string;
  html: string;
  text: string;
  supabaseStaticHtml?: string;
}

interface AdminEmailsPanelProps {
  configStatus: EmailConfigStatus;
  superAdminEmail: string;
  previews: PreviewEmailRecord[];
}

type ViewMode = "desktop" | "mobile" | "text" | "supabase";

export function AdminEmailsPanel({
  configStatus,
  superAdminEmail,
  previews,
}: AdminEmailsPanelProps) {
  const [selectedId, setSelectedId] = useState<EmailTemplateId>(
    previews[0]?.meta.id ?? "magic_link",
  );
  const [viewMode, setViewMode] = useState<ViewMode>("desktop");
  const [testRecipient, setTestRecipient] = useState(superAdminEmail);
  const [sending, setSending] = useState(false);

  const selected =
    previews.find((item) => item.meta.id === selectedId) ?? previews[0];

  const categories = Array.from(
    new Set(previews.map((item) => item.meta.category)),
  );

  const copyText = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied`);
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSending(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/admin/emails/test", {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          templateId: selected.meta.id,
          to: testRecipient.trim() || superAdminEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to send test email");
      }
      toast.success(
        `Sent "${selected.meta.name}" to ${data.to} (Resend ID: ${data.id})`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not send test email",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="section-kicker">Platform Admin · Resend &amp; Auth</p>
            <ScopeBadge scope="platform" />
          </div>
          <h1 className="heading-display mt-1.5 text-[26px] leading-tight sm:text-[30px]">
            Email Studio
          </h1>
          <p className="mt-1.5 text-sm text-ink-600">
            Preview every platform-wide Lawstack auth and transactional email,
            verify Resend keys, and send live test messages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className={cn(
              "gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
              configStatus.resendConfigured
                ? "border-success-500/25 bg-success-500/10 text-success-500"
                : "border-amber-500/30 bg-amber-50 text-amber-800",
            )}
          >
            {configStatus.resendConfigured ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            {configStatus.resendConfigured
              ? "Resend key configured"
              : "RESEND_API_KEY missing"}
          </Badge>
          <Badge
            variant="outline"
            className={cn(
              "gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
              configStatus.supabaseHookConfigured
                ? "border-success-500/25 bg-success-500/10 text-success-500"
                : "border-amber-500/30 bg-amber-50 text-amber-800",
            )}
          >
            {configStatus.supabaseHookConfigured ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            {configStatus.supabaseHookConfigured
              ? "Auth hook secret configured"
              : "SUPABASE_AUTH_HOOK_SECRET missing"}
          </Badge>
        </div>
      </div>

      {/* Environment & Webhook Reference Strip */}
      <div className="surface-card grid gap-4 p-5 sm:grid-cols-3">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-wider text-ink-500 uppercase">
            Sender address (EMAIL_FROM)
          </p>
          <p className="truncate font-mono text-xs font-medium text-navy-950">
            {configStatus.emailFrom}
          </p>
          {configStatus.usingDefaultFrom && (
            <p className="text-[11.5px] text-amber-700">
              Using Resend sandbox default. Set EMAIL_FROM to your verified
              domain for production.
            </p>
          )}
        </div>

        <div className="space-y-1 sm:col-span-2">
          <p className="text-[11px] font-semibold tracking-wider text-ink-500 uppercase">
            Supabase Send Email Hook URL
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-surface px-2.5 py-1.5 font-mono text-xs text-navy-950">
              {configStatus.webhookUrl}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                void copyText(configStatus.webhookUrl, "Webhook URL")
              }
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              Copy URL
            </Button>
          </div>
          <p className="text-[11.5px] text-ink-500">
            Paste into Supabase Dashboard &rarr; Authentication &rarr; Hooks
            &rarr; Send Email (HTTPS) with your generated{" "}
            <code className="font-mono">SUPABASE_AUTH_HOOK_SECRET</code>.
          </p>
        </div>
      </div>

      {/* Split Studio */}
      {selected && (
        <div className="grid gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
          {/* Template Directory */}
          <aside className="surface-card h-fit p-3.5">
            <div className="space-y-4">
              {categories.map((category) => (
                <div key={category}>
                  <p className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-ink-500 uppercase">
                    {category}
                  </p>
                  <div className="space-y-1">
                    {previews
                      .filter((item) => item.meta.category === category)
                      .map((item) => {
                        const active = item.meta.id === selected.meta.id;
                        return (
                          <button
                            key={item.meta.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(item.meta.id);
                              if (
                                viewMode === "supabase" &&
                                !item.supabaseStaticHtml
                              ) {
                                setViewMode("desktop");
                              }
                            }}
                            className={cn(
                              "w-full rounded-xl px-3 py-2.5 text-left transition-colors",
                              active
                                ? "bg-navy-950 text-white"
                                : "text-navy-950 hover:bg-surface",
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13px] font-semibold leading-snug">
                                {item.meta.name}
                              </span>
                              <Mail
                                className={cn(
                                  "h-3.5 w-3.5 shrink-0",
                                  active ? "text-white/75" : "text-ink-400",
                                )}
                              />
                            </div>
                            <p
                              className={cn(
                                "mt-0.5 truncate text-[11.5px]",
                                active ? "text-white/70" : "text-ink-500",
                              )}
                            >
                              {item.meta.trigger}
                            </p>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Live Preview & Test Send Workspace */}
          <section className="space-y-4">
            <div className="surface-card p-5">
              <div className="flex flex-col gap-4 border-b border-border/80 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-lg font-semibold text-navy-950">
                      {selected.meta.name}
                    </h2>
                    <Badge variant="secondary">{selected.meta.category}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-600">
                    {selected.meta.description}
                  </p>
                  <dl className="mt-3 space-y-1 text-xs">
                    <div className="flex gap-2">
                      <dt className="w-16 shrink-0 font-semibold text-ink-500">
                        Subject
                      </dt>
                      <dd className="font-medium text-navy-950">
                        {selected.subject}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-16 shrink-0 font-semibold text-ink-500">
                        Preview
                      </dt>
                      <dd className="text-ink-600">{selected.previewText}</dd>
                    </div>
                  </dl>
                </div>

                {/* Test Send Form */}
                <form
                  onSubmit={handleSendTest}
                  className="flex shrink-0 flex-col gap-2 sm:w-64"
                >
                  <Input
                    type="email"
                    required
                    value={testRecipient}
                    onChange={(e) => setTestRecipient(e.target.value)}
                    placeholder="you@firm.com"
                    className="h-9 text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={sending || !configStatus.resendConfigured}
                  >
                    {sending ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Send test via Resend
                  </Button>
                </form>
              </div>

              {/* Viewport & Source Toolbar */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-xl bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode("desktop")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      viewMode === "desktop"
                        ? "bg-white text-navy-950 shadow-2xs"
                        : "text-ink-600 hover:text-navy-950",
                    )}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("mobile")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      viewMode === "mobile"
                        ? "bg-white text-navy-950 shadow-2xs"
                        : "text-ink-600 hover:text-navy-950",
                    )}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Mobile
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("text")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      viewMode === "text"
                        ? "bg-white text-navy-950 shadow-2xs"
                        : "text-ink-600 hover:text-navy-950",
                    )}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Plain text
                  </button>
                  {selected.supabaseStaticHtml && (
                    <button
                      type="button"
                      onClick={() => setViewMode("supabase")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                        viewMode === "supabase"
                          ? "bg-white text-navy-950 shadow-2xs"
                          : "text-ink-600 hover:text-navy-950",
                      )}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      Supabase SMTP HTML
                    </button>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copyText(
                      viewMode === "text"
                        ? selected.text
                        : viewMode === "supabase" && selected.supabaseStaticHtml
                          ? selected.supabaseStaticHtml
                          : selected.html,
                      viewMode === "text"
                        ? "Plain text"
                        : viewMode === "supabase"
                          ? "Supabase Go template HTML"
                          : "Email HTML",
                    )
                  }
                >
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  Copy{" "}
                  {viewMode === "text"
                    ? "text"
                    : viewMode === "supabase"
                      ? "Supabase HTML"
                      : "HTML"}
                </Button>
              </div>

              {/* Preview Stage */}
              <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-paper">
                {viewMode === "text" ? (
                  <pre className="max-h-[680px] overflow-auto p-6 font-mono text-xs leading-relaxed whitespace-pre-wrap text-navy-950">
                    {selected.text}
                  </pre>
                ) : viewMode === "supabase" && selected.supabaseStaticHtml ? (
                  <pre className="max-h-[680px] overflow-auto p-6 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-navy-950">
                    {selected.supabaseStaticHtml}
                  </pre>
                ) : (
                  <div className="flex justify-center bg-[#ece9e1]/60 p-4 sm:p-6">
                    <iframe
                      title={`${selected.meta.name} email preview`}
                      srcDoc={selected.html}
                      sandbox="allow-same-origin"
                      className={cn(
                        "h-[680px] rounded-xl border border-border/80 bg-[#faf9f6] shadow-xs transition-all",
                        viewMode === "mobile" ? "w-full max-w-[390px]" : "w-full max-w-[680px]",
                      )}
                    />
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
