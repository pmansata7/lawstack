"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Save,
  Server,
  ShieldCheck,
  Trash2,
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
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { formatOrgTypeLabel } from "@/lib/workspace/product-guide";
import type {
  PlatformEnvStatus,
  SanitizedOrgAiSetting,
} from "@/lib/admin/ai-settings-admin";

const PROVIDERS = [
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
] as const;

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
  { key: "granola", label: "Granola", envVar: "GRANOLA_API_KEY" },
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

  const [provider, setProvider] = useState(selectedOrg?.provider ?? "openai");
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
  const [apiKey, setApiKey] = useState("");
  const [granolaApiKey, setGranolaApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);

  const syncFormForOrg = (org: SanitizedOrgAiSetting | undefined) => {
    if (!org) return;
    setProvider(org.provider);
    setModel(org.model);
    setAnalysisModel(org.analysisModel);
    setDraftingModel(org.draftingModel);
    setTemperature(org.temperature);
    setApiKey("");
    setGranolaApiKey("");
    setShowKey(false);
  };

  const handleSelectOrg = (orgId: string | null) => {
    if (!orgId) return;
    setSelectedOrgId(orgId);
    const next = organizations.find((o) => o.organizationId === orgId);
    syncFormForOrg(next);
  };

  const currentProvider = PROVIDERS.find((p) => p.value === provider);
  const availableModels = currentProvider
    ? currentProvider.models.includes(model as never)
      ? [...currentProvider.models]
      : [model, ...currentProvider.models].filter(Boolean)
    : [model].filter(Boolean);

  const submitUpdate = async (extra?: {
    clearApiKey?: boolean;
    clearGranolaApiKey?: boolean;
  }) => {
    if (!selectedOrg) return;
    setSaving(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/admin/api-keys", {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          organizationId: selectedOrg.organizationId,
          provider,
          model,
          analysisModel,
          draftingModel,
          temperature,
          apiKey: extra?.clearApiKey ? undefined : apiKey || undefined,
          granolaApiKey: extra?.clearGranolaApiKey
            ? undefined
            : granolaApiKey || undefined,
          clearApiKey: extra?.clearApiKey ?? false,
          clearGranolaApiKey: extra?.clearGranolaApiKey ?? false,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to update API keys");
      }

      const updated = json.settings as SanitizedOrgAiSetting;
      setOrganizations((prev) =>
        prev.map((item) =>
          item.organizationId === updated.organizationId ? updated : item,
        ),
      );
      syncFormForOrg(updated);
      toast.success(
        extra?.clearApiKey
          ? "Saved AI API key removed — falling back to platform env"
          : extra?.clearGranolaApiKey
            ? "Saved Granola API key removed"
            : `Updated API keys for ${updated.organizationName}`,
      );
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save API keys",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-kicker">Super Admin</p>
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-navy-950 px-2.5 py-0.5 text-[11px] font-medium text-white">
            <ShieldCheck className="h-3 w-3 shrink-0" />
            <span className="truncate">Restricted to {superAdminEmail}</span>
          </span>
        </div>
        <h1 className="heading-display mt-2 text-[25px] sm:text-[32px]">
          API Keys &amp; AI Configuration
        </h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          Centralized credential management for Lawstack. Law firm, in-house,
          and court workspaces cannot view or edit API keys.
        </p>
      </div>

      {/* Platform deployment env status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Server className="h-4 w-4 shrink-0 text-primary" />
            Platform Environment Keys
          </CardTitle>
          <CardDescription>
            Server-side deployment defaults. Workspaces without an organization
            override automatically use these credentials.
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

      {/* Organization overrides */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 shrink-0 text-primary" />
            Organization API Key Overrides
          </CardTitle>
          <CardDescription>
            Optionally override the AI provider, model routing, or Granola API
            key for a specific organization. Keys are write-only and never
            returned to the browser.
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
                <Select value={selectedOrg.organizationId} onValueChange={handleSelectOrg}>
                  <SelectTrigger id="admin-org-select" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {organizations.map((org) => (
                      <SelectItem
                        key={org.organizationId}
                        value={org.organizationId}
                      >
                        {org.organizationName} ({formatOrgTypeLabel(org.organizationType)})
                        {org.hasApiKey ? " · Custom AI key" : " · Platform env"}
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
                  {selectedOrg.hasApiKey ? (
                    <span className="inline-flex items-center gap-1 font-medium text-success-500">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Org AI key set
                    </span>
                  ) : (
                    <span>Using platform env AI key</span>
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
                    const nextProvider = value ?? "openai";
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
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* AI API Key */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="admin-apiKey" className="flex flex-wrap items-center gap-1">
                    Provider API Key
                    {selectedOrg.hasApiKey && (
                      <span className="text-xs font-normal text-success-500">
                        (configured — enter a new key to replace)
                      </span>
                    )}
                  </Label>
                  {selectedOrg.hasApiKey && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={saving}
                      onClick={() => void submitUpdate({ clearApiKey: true })}
                      className="text-xs text-destructive hover:text-destructive"
                    >
                      <Trash2 className="mr-1 h-3 w-3" />
                      Clear key
                    </Button>
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    id="admin-apiKey"
                    type={showKey ? "text" : "password"}
                    placeholder={
                      selectedOrg.hasApiKey ? "••••••••••••" : "sk-..."
                    }
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="shrink-0"
                    aria-label={showKey ? "Hide API key" : "Show API key"}
                    onClick={() => setShowKey((prev) => !prev)}
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Leave empty to keep the current setting, or clear the key to
                  fall back to server environment credentials.
                </p>
              </div>

              {/* Granola API Key */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="admin-granolaApiKey" className="flex flex-wrap items-center gap-1">
                    Granola API Key
                    {selectedOrg.hasGranolaApiKey && (
                      <span className="text-xs font-normal text-success-500">
                        (configured — enter a new key to replace)
                      </span>
                    )}
                  </Label>
                  {selectedOrg.hasGranolaApiKey && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={saving}
                      onClick={() =>
                        void submitUpdate({ clearGranolaApiKey: true })
                      }
                      className="text-xs text-destructive hover:text-destructive"
                    >
                      <Trash2 className="mr-1 h-3 w-3" />
                      Clear key
                    </Button>
                  )}
                </div>
                <Input
                  id="admin-granolaApiKey"
                  type="password"
                  placeholder={
                    selectedOrg.hasGranolaApiKey ? "••••••••••••" : "grn_..."
                  }
                  value={granolaApiKey}
                  onChange={(e) => setGranolaApiKey(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  From Granola → Settings → Connectors → API keys. Used to
                  browse and import meeting transcripts into cases.
                </p>
              </div>

              <Separator />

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
                Save Configuration
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
