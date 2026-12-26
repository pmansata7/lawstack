"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ScopeBadge } from "@/components/settings/scope-badge";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { formatOrgTypeLabel } from "@/lib/workspace/product-guide";
import type {
  PlatformEnvStatus,
  SanitizedOrgAiSetting,
} from "@/lib/admin/ai-settings-admin";
import type { AiProvider } from "@/lib/ai/provider";

const PROVIDERS: ReadonlyArray<{
  value: AiProvider;
  label: string;
  models: readonly string[];
}> = [
  {
    value: "openai",
    label: "OpenAI (GPT-4o, GPT-4 Turbo)",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1-preview"],
  },
  {
    value: "openrouter",
    label: "OpenRouter (Claude, GLM, GPT, …)",
    models: [
      "anthropic/claude-opus-5.5",
      "anthropic/claude-fable-5.1",
      "anthropic/claude-sonnet-5.5",
      "anthropic/claude-haiku-5.5",
      "z-ai/glm-5.3-flash",
      "openai/gpt-6-astra",
    ],
  },
  {
    value: "anthropic",
    label: "Anthropic Claude (Claude 3.5 Sonnet, Opus)",
    models: [
      "claude-sonnet-4-20250514",
      "claude-3-5-sonnet-20241022",
      "claude-3-opus-20240229",
      "claude-3-haiku-20240307",
    ],
  },
  {
    value: "bedrock",
    label: "AWS Bedrock (Claude, Llama, etc.)",
    models: [
      "anthropic.claude-3-5-sonnet-20241022-v2:0",
      "anthropic.claude-3-opus-20240229-v1:0",
      "meta.llama3-70b-instruct-v1:0",
    ],
  },
];

const ENV_PROVIDER_ROWS: Array<{
  key: keyof PlatformEnvStatus["providers"];
  label: string;
  envVar: string;
}> = [
  { key: "openai", label: "OpenAI & Whisper", envVar: "OPENAI_API_KEY" },
  { key: "openrouter", label: "OpenRouter", envVar: "OPENROUTER_API_KEY" },
  { key: "anthropic", label: "Anthropic", envVar: "ANTHROPIC_API_KEY" },
  {
    key: "bedrock",
    label: "AWS Bedrock",
    envVar: "AWS_ACCESS_KEY_ID / SECRET",
  },
  { key: "resend", label: "Resend Email", envVar: "RESEND_API_KEY" },
  {
    key: "twilio",
    label: "Twilio Voice Intake",
    envVar: "TWILIO_ACCOUNT_SID / AUTH_TOKEN",
  },
];

interface AdminApiKeysPanelProps {
  superAdminEmail: string;
  currentOrgId: string;
  platformEnv: PlatformEnvStatus;
  initialOrganizations: SanitizedOrgAiSetting[];
}

export function AdminApiKeysPanel({
  superAdminEmail,
  currentOrgId,
  platformEnv,
  initialOrganizations,
}: AdminApiKeysPanelProps) {
  const router = useRouter();
  const [organizations, setOrganizations] =
    useState<SanitizedOrgAiSetting[]>(initialOrganizations);
  const [selectedOrgId, setSelectedOrgId] = useState<string>(
    initialOrganizations.find((o) => o.organizationId === currentOrgId)
      ?.organizationId ??
      initialOrganizations[0]?.organizationId ??
      "",
  );

  const selectedOrg =
    organizations.find((o) => o.organizationId === selectedOrgId) ??
    organizations[0] ??
    null;

  const [provider, setProvider] = useState<AiProvider>(
    selectedOrg?.provider ?? platformEnv.defaultProvider,
  );
  const [model, setModel] = useState(selectedOrg?.model ?? "gpt-4o");
  const [analysisModel, setAnalysisModel] = useState(
    selectedOrg?.analysisModel ?? "",
  );
  const [draftingModel, setDraftingModel] = useState(
    selectedOrg?.draftingModel ?? "",
  );
  const [temperature, setTemperature] = useState(
    selectedOrg?.temperature ?? 0.7,
  );
  const [saving, setSaving] = useState(false);

  const syncFormForOrg = (org: SanitizedOrgAiSetting | undefined) => {
    if (!org) return;
    setProvider(org.provider);
    setModel(org.model);
    setAnalysisModel(org.analysisModel);
    setDraftingModel(org.draftingModel);
    setTemperature(org.temperature);
  };

  const handleSelectOrg = (orgId: string | null) => {
    if (!orgId) return;
    setSelectedOrgId(orgId);
    const next = organizations.find((o) => o.organizationId === orgId);
    syncFormForOrg(next);
  };

  const currentProvider = PROVIDERS.find((p) => p.value === provider);
  const availableModels = currentProvider
    ? currentProvider.models.includes(model)
      ? [...currentProvider.models]
      : [model, ...currentProvider.models].filter(Boolean)
    : [model].filter(Boolean);
  const selectedProviderHasEnvKey = platformEnv.providers[provider];

  const submitUpdate = async (extra?: { resetToPlatformDefault?: boolean }) => {
    if (!selectedOrg) return;
    setSaving(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/admin/api-keys", {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify(
          extra?.resetToPlatformDefault
            ? {
                organizationId: selectedOrg.organizationId,
                resetToPlatformDefault: true,
              }
            : {
                organizationId: selectedOrg.organizationId,
                provider,
                model,
                analysisModel,
                draftingModel,
                temperature,
              },
        ),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to update AI routing");
      }

      const updated = json.settings as SanitizedOrgAiSetting;
      setOrganizations((prev) =>
        prev.map((item) =>
          item.organizationId === updated.organizationId ? updated : item,
        ),
      );
      syncFormForOrg(updated);
      toast.success(
        extra?.resetToPlatformDefault
          ? `Reset ${updated.organizationName} to platform AI defaults`
          : `Updated AI routing for ${updated.organizationName}`,
      );
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save AI routing",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-kicker">Platform Admin</p>
          <ScopeBadge scope="platform" />
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-600 ring-1 ring-navy-950/8">
            <ShieldCheck className="h-3 w-3 shrink-0 text-navy-950" />
            <span className="truncate">Restricted to {superAdminEmail}</span>
          </span>
        </div>
        <h1 className="heading-display mt-2 text-[25px] sm:text-[32px]">
          Platform Keys &amp; AI Routing
        </h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          All AI, Whisper transcription, email, and voice credentials are
          managed centrally as server-side platform environment keys for all of
          Lawstack. Personal Granola keys are managed per user under{" "}
          <Link
            href="/settings/integrations"
            className="font-medium text-navy-950 underline underline-offset-2"
          >
            Your Account → Integrations
          </Link>
          .
        </p>
      </div>

      {/* Platform deployment env status */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Server className="h-4 w-4 shrink-0 text-primary" />
              Platform Environment Keys
            </CardTitle>
            <ScopeBadge scope="platform" label="All of Lawstack" />
          </div>
          <CardDescription>
            Server-side deployment credentials shared across every organization
            on Lawstack. Rotate or update these in your hosting environment
            (e.g. Vercel Environment Variables).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-600">
            <span className="max-w-full break-all rounded-lg bg-surface px-2.5 py-1 font-medium text-navy-950">
              AI_PROVIDER: {platformEnv.defaultProvider}
            </span>
            {platformEnv.defaultModel && (
              <span className="max-w-full break-all rounded-lg bg-surface px-2.5 py-1 font-medium text-navy-950">
                AI_MODEL: {platformEnv.defaultModel}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {ENV_PROVIDER_ROWS.map((row) => {
              const configured = platformEnv.providers[row.key];
              return (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-2 rounded-xl bg-surface/75 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-navy-950">
                      {row.label}
                    </p>
                    <p className="truncate font-mono text-[11px] text-ink-500">
                      {row.envVar}
                    </p>
                  </div>
                  <Badge
                    variant={configured ? "secondary" : "outline"}
                    className={
                      configured
                        ? "shrink-0 bg-success-500/12 text-success-500"
                        : "shrink-0 text-ink-500"
                    }
                  >
                    {configured ? "Configured" : "Not set"}
                  </Badge>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Organization model routing */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <SlidersHorizontal className="h-4 w-4 shrink-0 text-primary" />
              Organization AI Model Routing
            </CardTitle>
            <ScopeBadge
              scope="organization"
              label={
                selectedOrg
                  ? `Override · ${selectedOrg.organizationName}`
                  : "Per-organization override"
              }
            />
          </div>
          <CardDescription>
            Optionally override the AI provider, model routing, or temperature
            for a single organization. All requests still authenticate with the
            platform environment keys above.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {!selectedOrg ? (
            <p className="text-sm text-muted-foreground">
              No organizations found in the database yet.
            </p>
          ) : (
            <>
              {/* Organization picker */}
              <div className="space-y-2">
                <Label htmlFor="admin-org-select">Target Organization</Label>
                <Select
                  value={selectedOrg.organizationId}
                  onValueChange={handleSelectOrg}
                >
                  <SelectTrigger id="admin-org-select" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {organizations.map((org) => (
                      <SelectItem
                        key={org.organizationId}
                        value={org.organizationId}
                      >
                        {org.organizationName} (
                        {formatOrgTypeLabel(org.organizationType)})
                        {org.hasCustomRouting
                          ? " · Custom routing"
                          : " · Platform defaults"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-ink-500">
                  <span className="inline-flex items-center gap-1 font-medium text-navy-950">
                    <Building2 className="h-3.5 w-3.5 text-ink-400" />
                    {formatOrgTypeLabel(selectedOrg.organizationType)}
                  </span>
                  <span>·</span>
                  <span>
                    {selectedOrg.memberCount}{" "}
                    {selectedOrg.memberCount === 1 ? "member" : "members"}
                  </span>
                  <span>·</span>
                  {selectedOrg.hasCustomRouting ? (
                    <span className="inline-flex items-center gap-1 font-medium text-success-500">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Custom routing active
                    </span>
                  ) : (
                    <span>Using platform default routing</span>
                  )}
                </div>
              </div>

              <Separator />

              {/* Provider */}
              <div className="space-y-2">
                <Label htmlFor="admin-provider">AI Provider</Label>
                <Select
                  value={provider}
                  onValueChange={(value: string | null) => {
                    const nextProvider = (value ?? "openai") as AiProvider;
                    setProvider(nextProvider);
                    const firstModel =
                      PROVIDERS.find((p) => p.value === nextProvider)
                        ?.models[0] ?? "";
                    if (firstModel) setModel(firstModel);
                  }}
                >
                  <SelectTrigger id="admin-provider" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROVIDERS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                        {platformEnv.providers[p.value]
                          ? ""
                          : " (platform key not set)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!selectedProviderHasEnvKey && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    No platform environment key is configured for {provider}.
                    Requests will fall back to the configured platform default (
                    {platformEnv.defaultProvider}) until its env key is added.
                  </p>
                )}
              </div>

              {/* Default Model */}
              <div className="space-y-2">
                <Label htmlFor="admin-model">Default Model</Label>
                <Select
                  value={model}
                  onValueChange={(v: string | null) => setModel(v ?? "")}
                >
                  <SelectTrigger id="admin-model" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableModels.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Temperature */}
              <div className="space-y-2">
                <Label htmlFor="admin-temperature">
                  Temperature: {temperature.toFixed(1)}
                </Label>
                <Input
                  id="admin-temperature"
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                />
                <p className="text-xs text-muted-foreground">
                  Lower = more precise and consistent. Higher = more creative.
                </p>
              </div>

              <Separator />

              {/* Per-task model routing */}
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-medium">
                    Per-Task Model Routing (optional)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Use different models for analysis vs drafting.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="admin-analysisModel">Analysis Model</Label>
                    <Input
                      id="admin-analysisModel"
                      placeholder="Same as default"
                      value={analysisModel}
                      onChange={(e) => setAnalysisModel(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="admin-draftingModel">Drafting Model</Label>
                    <Input
                      id="admin-draftingModel"
                      placeholder="Same as default"
                      value={draftingModel}
                      onChange={(e) => setDraftingModel(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <Button
                  type="button"
                  className="h-10 w-full sm:h-9 sm:w-auto"
                  onClick={() => void submitUpdate()}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  Save Routing
                </Button>
                {selectedOrg.hasCustomRouting && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 w-full sm:h-9 sm:w-auto"
                    onClick={() =>
                      void submitUpdate({ resetToPlatformDefault: true })
                    }
                    disabled={saving}
                  >
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Reset to Platform Defaults
                  </Button>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
