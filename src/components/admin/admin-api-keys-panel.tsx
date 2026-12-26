"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  RotateCcw,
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
  PlatformAiStatus,
  PlatformProviderCredentialStatus,
  SanitizedOrgAiSetting,
} from "@/lib/admin/ai-settings-admin";

const PROVIDERS = [
  {
    value: "openai",
    shortLabel: "OpenAI",
    label: "OpenAI (GPT-4o, GPT-4 Turbo)",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1-preview"],
  },
  {
    value: "openrouter",
    shortLabel: "OpenRouter",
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
    shortLabel: "Anthropic",
    label: "Anthropic Claude (Claude Sonnet 4, 3.5)",
    models: [
      "claude-sonnet-4-20250514",
      "claude-3-5-sonnet-20241022",
      "claude-3-opus-20240229",
      "claude-3-haiku-20240307",
    ],
  },
  {
    value: "bedrock",
    shortLabel: "AWS Bedrock",
    label: "AWS Bedrock (Claude, Llama, etc.)",
    models: [
      "anthropic.claude-3-5-sonnet-20241022-v2:0",
      "anthropic.claude-3-opus-20240229-v1:0",
      "meta.llama3-70b-instruct-v1:0",
    ],
  },
] as const;

type PlatformKeySlot = keyof PlatformAiStatus["providers"];

const PLATFORM_KEY_META: Array<{
  key: PlatformKeySlot;
  label: string;
  envVar: string;
  placeholder: string;
  description: string;
}> = [
  {
    key: "openai",
    label: "OpenAI & Whisper",
    envVar: "OPENAI_API_KEY",
    placeholder: "sk-...",
    description:
      "Powers OpenAI chat/drafting, Whisper audio transcription, and public intake voice TTS.",
  },
  {
    key: "openrouter",
    label: "OpenRouter",
    envVar: "OPENROUTER_API_KEY",
    placeholder: "sk-or-...",
    description:
      "Optional multi-model gateway to route across Claude, GPT, and GLM behind one key.",
  },
  {
    key: "anthropic",
    label: "Anthropic",
    envVar: "ANTHROPIC_API_KEY",
    placeholder: "sk-ant-...",
    description: "Optional direct Anthropic API key for Claude models.",
  },
  {
    key: "bedrock",
    label: "AWS Bedrock",
    envVar: "AWS_ACCESS_KEY_ID / SECRET",
    placeholder: "AKIA...",
    description:
      "Optional AWS IAM credentials for running Claude or Llama inside your AWS account.",
  },
  {
    key: "granola",
    label: "Granola",
    envVar: "GRANOLA_API_KEY",
    placeholder: "grn_...",
    description:
      "Optional fallback for Granola meeting sync. Per-org keys below are recommended for firm isolation.",
  },
];

const AUTO_MODEL_VALUE = "__auto__";

function getProviderLabel(value: string): string {
  return PROVIDERS.find((p) => p.value === value)?.label ?? value;
}

function getProviderShortLabel(value: string): string {
  return PROVIDERS.find((p) => p.value === value)?.shortLabel ?? value;
}

function getCredentialBadge(status: PlatformProviderCredentialStatus): {
  label: string;
  className: string;
  variant: "secondary" | "outline";
} {
  if (status.source === "database") {
    return {
      label: "Saved in Admin",
      variant: "secondary",
      className: "shrink-0 bg-success-500/12 text-success-500",
    };
  }
  if (status.source === "env") {
    return {
      label: "Env var",
      variant: "secondary",
      className: "shrink-0 bg-success-500/12 text-success-500",
    };
  }
  return {
    label: "Not set",
    variant: "outline",
    className: "shrink-0 text-ink-500",
  };
}

interface AdminApiKeysPanelProps {
  superAdminEmail: string;
  currentOrgId: string;
  initialPlatformConfig: PlatformAiStatus;
  initialOrganizations: SanitizedOrgAiSetting[];
}

export function AdminApiKeysPanel({
  superAdminEmail,
  currentOrgId,
  initialPlatformConfig,
  initialOrganizations,
}: AdminApiKeysPanelProps) {
  const router = useRouter();

  // ─── Platform defaults state ──────────────────────────────────────
  const [platformConfig, setPlatformConfig] = useState<PlatformAiStatus>(
    initialPlatformConfig,
  );
  const [platformProvider, setPlatformProvider] = useState<string>(
    initialPlatformConfig.defaultProvider,
  );
  const [platformModel, setPlatformModel] = useState<string>(
    initialPlatformConfig.defaultModel ?? AUTO_MODEL_VALUE,
  );
  const [expandedSlot, setExpandedSlot] = useState<PlatformKeySlot | null>(
    null,
  );
  const [platformOpenaiKey, setPlatformOpenaiKey] = useState("");
  const [platformOpenrouterKey, setPlatformOpenrouterKey] = useState("");
  const [platformAnthropicKey, setPlatformAnthropicKey] = useState("");
  const [platformAwsAccessKeyId, setPlatformAwsAccessKeyId] = useState("");
  const [platformAwsSecretAccessKey, setPlatformAwsSecretAccessKey] =
    useState("");
  const [platformAwsRegion, setPlatformAwsRegion] = useState(
    initialPlatformConfig.awsRegion || "us-east-1",
  );
  const [platformGranolaKey, setPlatformGranolaKey] = useState("");
  const [showPlatformSecret, setShowPlatformSecret] = useState(false);
  const [savingPlatform, setSavingPlatform] = useState(false);

  // ─── Organization overrides state ─────────────────────────────────
  const [organizations, setOrganizations] =
    useState<SanitizedOrgAiSetting[]>(initialOrganizations);
  const [orgSectionOpen, setOrgSectionOpen] = useState(true);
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

  const [provider, setProvider] = useState(
    selectedOrg?.provider ?? initialPlatformConfig.defaultProvider,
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
  const [apiKey, setApiKey] = useState("");
  const [granolaApiKey, setGranolaApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [savingOrg, setSavingOrg] = useState(false);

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

  const platformProviderDef = PROVIDERS.find(
    (p) => p.value === platformProvider,
  );
  const platformAvailableModels = platformProviderDef
    ? platformModel !== AUTO_MODEL_VALUE &&
      !platformProviderDef.models.includes(platformModel as never)
      ? [platformModel, ...platformProviderDef.models]
      : [...platformProviderDef.models]
    : [];

  const selectedPlatformProviderStatus =
    platformConfig.providers[
      platformProvider as keyof PlatformAiStatus["providers"]
    ];

  const pendingPlatformKeyCount = [
    platformOpenaiKey.trim(),
    platformOpenrouterKey.trim(),
    platformAnthropicKey.trim(),
    platformAwsAccessKeyId.trim() || platformAwsSecretAccessKey.trim(),
    platformGranolaKey.trim(),
  ].filter(Boolean).length;

  const clearDraftPlatformSecrets = () => {
    setPlatformOpenaiKey("");
    setPlatformOpenrouterKey("");
    setPlatformAnthropicKey("");
    setPlatformAwsAccessKeyId("");
    setPlatformAwsSecretAccessKey("");
    setPlatformGranolaKey("");
    setShowPlatformSecret(false);
  };

  const submitPlatformUpdate = async (clearAction?: {
    slot: PlatformKeySlot;
  }) => {
    setSavingPlatform(true);
    try {
      const headers = await getAuthFetchHeaders();
      const payload: Record<string, unknown> = clearAction
        ? {
            clearOpenaiApiKey: clearAction.slot === "openai",
            clearOpenrouterApiKey: clearAction.slot === "openrouter",
            clearAnthropicApiKey: clearAction.slot === "anthropic",
            clearBedrockCredentials: clearAction.slot === "bedrock",
            clearGranolaApiKey: clearAction.slot === "granola",
          }
        : {
            defaultProvider: platformProvider,
            defaultModel:
              platformModel === AUTO_MODEL_VALUE ? null : platformModel,
            clearDefaultModel: platformModel === AUTO_MODEL_VALUE,
            openaiApiKey: platformOpenaiKey.trim() || undefined,
            openrouterApiKey: platformOpenrouterKey.trim() || undefined,
            anthropicApiKey: platformAnthropicKey.trim() || undefined,
            awsAccessKeyId: platformAwsAccessKeyId.trim() || undefined,
            awsSecretAccessKey: platformAwsSecretAccessKey.trim() || undefined,
            awsRegion: platformAwsRegion.trim() || undefined,
            granolaApiKey: platformGranolaKey.trim() || undefined,
          };

      const res = await fetch("/api/admin/api-keys", {
        method: "PUT",
        credentials: "same-origin",
        headers,
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to update platform AI settings");
      }

      const nextPlatform = json.platformConfig as PlatformAiStatus;
      setPlatformConfig(nextPlatform);
      setPlatformProvider(nextPlatform.defaultProvider);
      setPlatformModel(nextPlatform.defaultModel ?? AUTO_MODEL_VALUE);
      setPlatformAwsRegion(nextPlatform.awsRegion || "us-east-1");
      clearDraftPlatformSecrets();
      setExpandedSlot(null);

      if (Array.isArray(json.organizations)) {
        const nextOrgs = json.organizations as SanitizedOrgAiSetting[];
        setOrganizations(nextOrgs);
        const refreshedSelected = nextOrgs.find(
          (o) => o.organizationId === selectedOrgId,
        );
        if (refreshedSelected && !refreshedSelected.hasCustomOverride) {
          syncFormForOrg(refreshedSelected);
        }
      }

      if (clearAction) {
        const meta = PLATFORM_KEY_META.find((m) => m.key === clearAction.slot);
        const nowSource = nextPlatform.providers[clearAction.slot].source;
        toast.success(
          nowSource === "env"
            ? `Cleared saved ${meta?.label ?? clearAction.slot} key — falling back to server env var`
            : `Cleared saved ${meta?.label ?? clearAction.slot} key`,
        );
      } else {
        toast.success("Platform AI defaults & keys updated");
      }
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to save platform settings",
      );
    } finally {
      setSavingPlatform(false);
    }
  };

  const currentProvider = PROVIDERS.find((p) => p.value === provider);
  const availableModels = currentProvider
    ? currentProvider.models.includes(model as never)
      ? [...currentProvider.models]
      : [model, ...currentProvider.models].filter(Boolean)
    : [model].filter(Boolean);

  const submitOrgUpdate = async (extra?: {
    clearApiKey?: boolean;
    clearGranolaApiKey?: boolean;
    resetToPlatformDefaults?: boolean;
  }) => {
    if (!selectedOrg) return;
    setSavingOrg(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/admin/api-keys", {
        method: "PATCH",
        credentials: "same-origin",
        headers,
        body: JSON.stringify(
          extra?.resetToPlatformDefaults
            ? {
                organizationId: selectedOrg.organizationId,
                resetToPlatformDefaults: true,
              }
            : {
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
              },
        ),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to update organization settings");
      }

      const updated = json.settings as SanitizedOrgAiSetting;
      setOrganizations((prev) =>
        prev.map((item) =>
          item.organizationId === updated.organizationId ? updated : item,
        ),
      );
      syncFormForOrg(updated);
      toast.success(
        extra?.resetToPlatformDefaults
          ? `${updated.organizationName} reset to platform defaults`
          : extra?.clearApiKey
            ? "Saved org AI key removed — now using platform credentials"
            : extra?.clearGranolaApiKey
              ? "Saved org Granola key removed"
              : `Updated overrides for ${updated.organizationName}`,
      );
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to save organization overrides",
      );
    } finally {
      setSavingOrg(false);
    }
  };

  const activeOverrideCount = organizations.filter(
    (o) => o.hasCustomOverride,
  ).length;

  const selectedOrgTriggerLabel = selectedOrg
    ? `${selectedOrg.organizationName} (${formatOrgTypeLabel(selectedOrg.organizationType)})`
    : "Select organization";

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

      {/* Platform Default AI & API Keys (Editable) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Server className="h-4 w-4 shrink-0 text-primary" />
            Platform Default AI &amp; API Keys
          </CardTitle>
          <CardDescription>
            Default provider, model, and credentials shared across all
            workspaces unless overridden per organization below. Keys saved here
            are encrypted at rest (AES-256-GCM), take effect immediately without
            redeploying, and override server environment variables.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Default Provider + Model */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="platform-default-provider">
                Default AI Provider
              </Label>
              <Select
                value={platformProvider}
                onValueChange={(value: string | null) => {
                  const nextProvider = value ?? "openai";
                  setPlatformProvider(nextProvider);
                  setPlatformModel(AUTO_MODEL_VALUE);
                }}
              >
                <SelectTrigger id="platform-default-provider" className="w-full">
                  <SelectValue>{getProviderLabel(platformProvider)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PROVIDERS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedPlatformProviderStatus &&
                !selectedPlatformProviderStatus.configured && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    Add a {getProviderShortLabel(platformProvider)} key below
                    before switching workspaces to this provider.
                  </p>
                )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="platform-default-model">Default Model</Label>
              <Select
                value={platformModel}
                onValueChange={(v: string | null) =>
                  setPlatformModel(v ?? AUTO_MODEL_VALUE)
                }
              >
                <SelectTrigger id="platform-default-model" className="w-full">
                  <SelectValue>
                    {platformModel === AUTO_MODEL_VALUE
                      ? `Provider default (${platformProviderDef?.models[0] ?? "auto"})`
                      : platformModel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AUTO_MODEL_VALUE}>
                    Provider default ({platformProviderDef?.models[0] ?? "auto"}
                    )
                  </SelectItem>
                  {platformAvailableModels.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator />

          {/* Editable provider key rows */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-navy-950">
                Provider &amp; Integration Keys
              </p>
              <span className="inline-flex items-center gap-1 text-xs text-ink-500">
                <Lock className="h-3 w-3 shrink-0" />
                Write-only · encrypted at rest
              </span>
            </div>

            <div className="space-y-2.5">
              {PLATFORM_KEY_META.map((row) => {
                const status = platformConfig.providers[row.key];
                const badge = getCredentialBadge(status);
                const isExpanded = expandedSlot === row.key;
                const hasPendingInput =
                  row.key === "openai"
                    ? Boolean(platformOpenaiKey.trim())
                    : row.key === "openrouter"
                      ? Boolean(platformOpenrouterKey.trim())
                      : row.key === "anthropic"
                        ? Boolean(platformAnthropicKey.trim())
                        : row.key === "bedrock"
                          ? Boolean(
                              platformAwsAccessKeyId.trim() ||
                                platformAwsSecretAccessKey.trim(),
                            )
                          : Boolean(platformGranolaKey.trim());

                return (
                  <div
                    key={row.key}
                    className="rounded-xl border border-border/60 bg-surface/65 p-3.5 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13.5px] font-semibold text-navy-950">
                            {row.label}
                          </p>
                          <span className="font-mono text-[11px] text-ink-500">
                            {row.envVar}
                          </span>
                          <Badge
                            variant={badge.variant}
                            className={badge.className}
                          >
                            {badge.label}
                          </Badge>
                          {hasPendingInput && (
                            <Badge
                              variant="outline"
                              className="border-primary/40 text-primary"
                            >
                              Unsaved key
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-ink-600">
                          {row.description}
                        </p>
                        {status.source === "database" && status.hasEnvKey && (
                          <p className="text-[11px] text-ink-500">
                            Overriding server env var (clearing reverts to env
                            var).
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {status.hasDbKey && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={savingPlatform}
                            onClick={() =>
                              void submitPlatformUpdate({ slot: row.key })
                            }
                            className="text-xs text-destructive hover:text-destructive"
                          >
                            <Trash2 className="mr-1 h-3 w-3" />
                            Clear
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant={isExpanded ? "secondary" : "outline"}
                          size="xs"
                          onClick={() => {
                            setExpandedSlot(isExpanded ? null : row.key);
                            setShowPlatformSecret(false);
                          }}
                        >
                          <Pencil className="mr-1 h-3 w-3" />
                          {isExpanded
                            ? "Close"
                            : status.configured
                              ? "Replace"
                              : "Add key"}
                        </Button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 space-y-3 border-t border-border/50 pt-3">
                        {row.key === "bedrock" ? (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <Label
                                htmlFor="platform-aws-access-key"
                                className="text-xs"
                              >
                                AWS Access Key ID
                              </Label>
                              <Input
                                id="platform-aws-access-key"
                                type={showPlatformSecret ? "text" : "password"}
                                placeholder="AKIA..."
                                value={platformAwsAccessKeyId}
                                onChange={(e) =>
                                  setPlatformAwsAccessKeyId(e.target.value)
                                }
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label
                                htmlFor="platform-aws-secret-key"
                                className="text-xs"
                              >
                                AWS Secret Access Key
                              </Label>
                              <div className="flex gap-2">
                                <Input
                                  id="platform-aws-secret-key"
                                  type={
                                    showPlatformSecret ? "text" : "password"
                                  }
                                  placeholder="••••••••••••"
                                  value={platformAwsSecretAccessKey}
                                  onChange={(e) =>
                                    setPlatformAwsSecretAccessKey(
                                      e.target.value,
                                    )
                                  }
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  className="shrink-0"
                                  aria-label={
                                    showPlatformSecret
                                      ? "Hide secret"
                                      : "Show secret"
                                  }
                                  onClick={() =>
                                    setShowPlatformSecret((prev) => !prev)
                                  }
                                >
                                  {showPlatformSecret ? (
                                    <EyeOff className="h-4 w-4" />
                                  ) : (
                                    <Eye className="h-4 w-4" />
                                  )}
                                </Button>
                              </div>
                            </div>
                            <div className="space-y-1.5 sm:col-span-2">
                              <Label
                                htmlFor="platform-aws-region"
                                className="text-xs"
                              >
                                AWS Region
                              </Label>
                              <Input
                                id="platform-aws-region"
                                type="text"
                                placeholder="us-east-1"
                                value={platformAwsRegion}
                                onChange={(e) =>
                                  setPlatformAwsRegion(e.target.value)
                                }
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <Label
                              htmlFor={`platform-key-${row.key}`}
                              className="text-xs"
                            >
                              {row.label} API Key
                            </Label>
                            <div className="flex gap-2">
                              <Input
                                id={`platform-key-${row.key}`}
                                type={showPlatformSecret ? "text" : "password"}
                                placeholder={
                                  status.configured
                                    ? "Enter a new key to replace…"
                                    : row.placeholder
                                }
                                value={
                                  row.key === "openai"
                                    ? platformOpenaiKey
                                    : row.key === "openrouter"
                                      ? platformOpenrouterKey
                                      : row.key === "anthropic"
                                        ? platformAnthropicKey
                                        : platformGranolaKey
                                }
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (row.key === "openai") {
                                    setPlatformOpenaiKey(val);
                                  } else if (row.key === "openrouter") {
                                    setPlatformOpenrouterKey(val);
                                  } else if (row.key === "anthropic") {
                                    setPlatformAnthropicKey(val);
                                  } else {
                                    setPlatformGranolaKey(val);
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="shrink-0"
                                aria-label={
                                  showPlatformSecret
                                    ? "Hide API key"
                                    : "Show API key"
                                }
                                onClick={() =>
                                  setShowPlatformSecret((prev) => !prev)
                                }
                              >
                                {showPlatformSecret ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              className="h-10 w-full sm:h-9 sm:w-auto"
              onClick={() => void submitPlatformUpdate()}
              disabled={savingPlatform}
            >
              {savingPlatform ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save Platform Defaults
              {pendingPlatformKeyCount > 0 &&
                ` (${pendingPlatformKeyCount} ${pendingPlatformKeyCount === 1 ? "key" : "keys"})`}
            </Button>

            {platformConfig.updatedAt && (
              <p className="text-xs text-ink-500">
                Last saved by {platformConfig.updatedByEmail ?? "Super Admin"}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Organization overrides */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                <KeyRound className="h-4 w-4 shrink-0 text-primary" />
                Organization API Key Overrides
                <Badge variant="outline" className="font-normal text-ink-500">
                  {activeOverrideCount === 0
                    ? "All using platform defaults"
                    : `${activeOverrideCount} ${activeOverrideCount === 1 ? "override" : "overrides"} active`}
                </Badge>
              </CardTitle>
              <CardDescription>
                Optional per-workspace exceptions — useful for firm-specific
                Granola accounts, bring-your-own-key billing, or routing one
                organization to a different provider or model.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="shrink-0 text-xs text-ink-600"
              onClick={() => setOrgSectionOpen((prev) => !prev)}
            >
              {orgSectionOpen ? (
                <>
                  Hide
                  <ChevronUp className="ml-1 h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Manage
                  <ChevronDown className="ml-1 h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>
        </CardHeader>

        {orgSectionOpen && (
          <CardContent className="space-y-5">
            {!selectedOrg ? (
              <p className="text-sm text-muted-foreground">
                No organizations found in the database yet.
              </p>
            ) : (
              <>
                {/* Organization picker */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="admin-org-select">
                      Target Organization
                    </Label>
                    {selectedOrg.hasCustomOverride && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={savingOrg}
                        onClick={() =>
                          void submitOrgUpdate({
                            resetToPlatformDefaults: true,
                          })
                        }
                        className="text-xs text-ink-600 hover:text-navy-950"
                      >
                        <RotateCcw className="mr-1 h-3 w-3" />
                        Reset to platform defaults
                      </Button>
                    )}
                  </div>
                  <Select
                    value={selectedOrg.organizationId}
                    onValueChange={handleSelectOrg}
                  >
                    <SelectTrigger id="admin-org-select" className="w-full">
                      <SelectValue>{selectedOrgTriggerLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {organizations.map((org) => (
                        <SelectItem
                          key={org.organizationId}
                          value={org.organizationId}
                        >
                          {org.organizationName} (
                          {formatOrgTypeLabel(org.organizationType)})
                          {org.hasApiKey
                            ? " · Custom AI key"
                            : org.hasCustomOverride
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
                    {selectedOrg.hasApiKey ? (
                      <span className="inline-flex items-center gap-1 font-medium text-success-500">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Custom org AI key set
                      </span>
                    ) : selectedOrg.hasCustomOverride ? (
                      <span>
                        Custom routing · using platform{" "}
                        {getProviderShortLabel(selectedOrg.provider)} key
                      </span>
                    ) : (
                      <span>Using platform defaults</span>
                    )}
                    {selectedOrg.hasGranolaApiKey && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-success-500">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Org Granola key set
                        </span>
                      </>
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
                      <SelectValue>{getProviderLabel(provider)}</SelectValue>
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
                    <Label
                      htmlFor="admin-apiKey"
                      className="flex flex-wrap items-center gap-1"
                    >
                      Provider API Key (optional)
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
                        disabled={savingOrg}
                        onClick={() =>
                          void submitOrgUpdate({ clearApiKey: true })
                        }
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
                    Leave empty to keep the current setting or use the matching
                    platform key configured above.
                  </p>
                </div>

                {/* Granola API Key */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label
                      htmlFor="admin-granolaApiKey"
                      className="flex flex-wrap items-center gap-1"
                    >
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
                        disabled={savingOrg}
                        onClick={() =>
                          void submitOrgUpdate({ clearGranolaApiKey: true })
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
                      <SelectValue>{model}</SelectValue>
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
                      <Label htmlFor="admin-analysisModel">
                        Analysis Model
                      </Label>
                      <Input
                        id="admin-analysisModel"
                        placeholder="Same as default"
                        value={analysisModel}
                        onChange={(e) => setAnalysisModel(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="admin-draftingModel">
                        Drafting Model
                      </Label>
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
                  onClick={() => void submitOrgUpdate()}
                  disabled={savingOrg}
                >
                  {savingOrg ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  Save Organization Override
                </Button>
              </>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
