"use client";

import { useState } from "react";
import Link from "next/link";
import { invalidateWorkspaceOrgMetrics } from "@/components/dashboard/use-workspace-org-metrics";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Pencil,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  SlidersHorizontal,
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
import { ScopeBadge } from "@/components/settings/scope-badge";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { formatOrgTypeLabel } from "@/lib/workspace/product-guide";
import type {
  PlatformEnvStatus,
  SanitizedOrgAiSetting,
} from "@/lib/admin/ai-settings-admin";
import type { PlatformProviderCredentialStatus } from "@/lib/ai/platform-config-core";
import type { AiProvider } from "@/lib/ai/provider";
import {
  applyCartesiaVoiceSelectChange,
  CARTESIA_STT_MODEL_OPTIONS,
  CARTESIA_TTS_MODEL_OPTIONS,
  CARTESIA_VOICE_PRESETS,
  CUSTOM_CARTESIA_VOICE_VALUE,
  isCustomCartesiaVoiceId,
  PLATFORM_VOICE_BACKEND_OPTIONS,
  resolveCartesiaVoiceSelectValue,
  VOICE_SETTING_AUTO_VALUE,
} from "@/lib/voice/platform-voice-config";

const PROVIDERS: ReadonlyArray<{
  value: AiProvider;
  shortLabel: string;
  label: string;
  models: readonly string[];
}> = [
  {
    value: "openrouter",
    shortLabel: "OpenRouter",
    label: "OpenRouter (Claude, GLM, GPT, …) — recommended primary",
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
    value: "openai",
    shortLabel: "OpenAI",
    label: "OpenAI (GPT-4o, Whisper, TTS)",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1-preview"],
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
];

type EditableAiSlot = keyof PlatformEnvStatus["aiKeyStatus"];

const EDITABLE_AI_KEY_ROWS: Array<{
  key: EditableAiSlot;
  label: string;
  envVar: string;
  placeholder: string;
  description: string;
}> = [
  {
    key: "cartesia",
    label: "Cartesia (platform voice)",
    envVar: "CARTESIA_API_KEY",
    placeholder: "sk_car_...",
    description:
      "Primary voice stack: intake Talk TTS, uploaded-audio STT (ink-whisper), case transcript transcription, and Twilio phone playback.",
  },
  {
    key: "openrouter",
    label: "OpenRouter (primary)",
    envVar: "OPENROUTER_API_KEY",
    placeholder: "sk-or-...",
    description:
      "Recommended platform default for chat, intake, and drafting (Claude, GPT, GLM, and more behind one key).",
  },
  {
    key: "openai",
    label: "OpenAI & Whisper",
    envVar: "OPENAI_API_KEY",
    placeholder: "sk-...",
    description:
      "Whisper when Cartesia STT is unset; OpenAI TTS fallback. Optional for OpenAI-native chat models.",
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
    key: "resend",
    label: "Resend (transactional email)",
    envVar: "RESEND_API_KEY",
    placeholder: "re_...",
    description:
      "Sends client intake invites, auth hook mail, and other platform email.",
  },
  {
    key: "twilio",
    label: "Twilio (phone intake)",
    envVar: "TWILIO_ACCOUNT_SID / AUTH_TOKEN",
    placeholder: "AC...",
    description:
      "Powers client intake by phone. Pair with the Twilio number and webhook base URL below.",
  },
  {
    key: "supabaseAuthHook",
    label: "Supabase auth email hook",
    envVar: "SUPABASE_AUTH_HOOK_SECRET",
    placeholder: "v1,whsec_...",
    description:
      "Webhook signing secret from Supabase → Authentication → Hooks → Send Email.",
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
  platformEnv: PlatformEnvStatus;
  initialOrganizations: SanitizedOrgAiSetting[];
}

export function AdminApiKeysPanel({
  superAdminEmail,
  currentOrgId,
  platformEnv: initialPlatformEnv,
  initialOrganizations,
}: AdminApiKeysPanelProps) {
  // ─── Editable Platform AI defaults & keys ─────────────────────────
  const [platformEnv, setPlatformEnv] =
    useState<PlatformEnvStatus>(initialPlatformEnv);
  const [platformProvider, setPlatformProvider] = useState<AiProvider>(
    initialPlatformEnv.defaultProvider,
  );
  const [platformModel, setPlatformModel] = useState<string>(
    initialPlatformEnv.defaultModel ?? AUTO_MODEL_VALUE,
  );
  const [expandedSlot, setExpandedSlot] = useState<EditableAiSlot | null>(null);
  const [cartesiaSecret, setCartesiaSecret] = useState("");
  const [openaiSecret, setOpenaiSecret] = useState("");
  const [openrouterSecret, setOpenrouterSecret] = useState("");
  const [anthropicSecret, setAnthropicSecret] = useState("");
  const [awsAccessKeyId, setAwsAccessKeyId] = useState("");
  const [awsSecretAccessKey, setAwsSecretAccessKey] = useState("");
  const [awsRegion, setAwsRegion] = useState(
    initialPlatformEnv.awsRegion || "us-east-1",
  );
  const [resendSecret, setResendSecret] = useState("");
  const [twilioAccountSid, setTwilioAccountSid] = useState("");
  const [twilioAuthToken, setTwilioAuthToken] = useState("");
  const [supabaseAuthHookSecret, setSupabaseAuthHookSecret] = useState("");
  const [intakeVoiceProvider, setIntakeVoiceProvider] = useState(
    initialPlatformEnv.voice.voiceProvider ?? "",
  );
  const [intakeCartesiaModel, setIntakeCartesiaModel] = useState(
    initialPlatformEnv.voice.cartesiaModel ?? "",
  );
  const [intakeCartesiaSttModel, setIntakeCartesiaSttModel] = useState(
    initialPlatformEnv.voice.cartesiaSttModel ?? "",
  );
  const [intakeCartesiaVoiceId, setIntakeCartesiaVoiceId] = useState(
    initialPlatformEnv.voice.cartesiaVoiceId ?? "",
  );
  const [customCartesiaVoiceMode, setCustomCartesiaVoiceMode] = useState(() =>
    isCustomCartesiaVoiceId(initialPlatformEnv.voice.cartesiaVoiceId ?? ""),
  );
  const [intakeCartesiaApiVersion, setIntakeCartesiaApiVersion] = useState(
    initialPlatformEnv.voice.cartesiaApiVersion ?? "",
  );
  const [intakeOpenAiTtsModel, setIntakeOpenAiTtsModel] = useState(
    initialPlatformEnv.voice.openAiTtsModel ?? "",
  );
  const [intakeOpenAiTtsVoice, setIntakeOpenAiTtsVoice] = useState(
    initialPlatformEnv.voice.openAiTtsVoice ?? "",
  );
  const [emailFrom, setEmailFrom] = useState(
    initialPlatformEnv.email.from ?? "",
  );
  const [emailReplyTo, setEmailReplyTo] = useState(
    initialPlatformEnv.email.replyTo ?? "",
  );
  const [twilioPhoneNumber, setTwilioPhoneNumber] = useState(
    initialPlatformEnv.twilio.phoneNumber ?? "",
  );
  const [twilioWebhookBaseUrl, setTwilioWebhookBaseUrl] = useState(
    initialPlatformEnv.twilio.webhookBaseUrl ?? "",
  );
  const [showPlatformSecret, setShowPlatformSecret] = useState(false);
  const [savingPlatform, setSavingPlatform] = useState(false);

  // ─── Per-Organization Model Routing ───────────────────────────────
  const [organizations, setOrganizations] =
    useState<SanitizedOrgAiSetting[]>(initialOrganizations);
  const [routingOpen, setRoutingOpen] = useState(true);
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
    selectedOrg?.provider ?? initialPlatformEnv.defaultProvider,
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
  const [savingOrg, setSavingOrg] = useState(false);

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

  const platformProviderDef = PROVIDERS.find(
    (p) => p.value === platformProvider,
  );
  const platformAvailableModels = platformProviderDef
    ? platformModel !== AUTO_MODEL_VALUE &&
      !platformProviderDef.models.includes(platformModel)
      ? [platformModel, ...platformProviderDef.models]
      : [...platformProviderDef.models]
    : [];

  const pendingPlatformKeyCount = [
    cartesiaSecret.trim(),
    openaiSecret.trim(),
    openrouterSecret.trim(),
    anthropicSecret.trim(),
    awsAccessKeyId.trim() || awsSecretAccessKey.trim(),
    resendSecret.trim(),
    twilioAccountSid.trim() || twilioAuthToken.trim(),
    supabaseAuthHookSecret.trim(),
  ].filter(Boolean).length;

  const clearDraftPlatformSecrets = () => {
    setCartesiaSecret("");
    setOpenaiSecret("");
    setOpenrouterSecret("");
    setAnthropicSecret("");
    setAwsAccessKeyId("");
    setAwsSecretAccessKey("");
    setResendSecret("");
    setTwilioAccountSid("");
    setTwilioAuthToken("");
    setSupabaseAuthHookSecret("");
    setShowPlatformSecret(false);
  };

  const submitPlatformUpdate = async (slotAction?: {
    type: "delete" | "restoreEnv";
    slot: EditableAiSlot;
  }) => {
    setSavingPlatform(true);
    try {
      const headers = await getAuthFetchHeaders();
      const payload: Record<string, unknown> =
        slotAction?.type === "delete"
          ? {
              clearCartesiaSecret: slotAction.slot === "cartesia",
              clearOpenaiSecret: slotAction.slot === "openai",
              clearOpenrouterSecret: slotAction.slot === "openrouter",
              clearAnthropicSecret: slotAction.slot === "anthropic",
              clearBedrockCredentials: slotAction.slot === "bedrock",
              clearResendSecret: slotAction.slot === "resend",
              clearTwilioCredentials: slotAction.slot === "twilio",
              clearSupabaseAuthHookSecret:
                slotAction.slot === "supabaseAuthHook",
            }
          : slotAction?.type === "restoreEnv"
            ? {
                restoreCartesiaEnv: slotAction.slot === "cartesia",
                restoreOpenaiEnv: slotAction.slot === "openai",
                restoreOpenrouterEnv: slotAction.slot === "openrouter",
                restoreAnthropicEnv: slotAction.slot === "anthropic",
                restoreBedrockEnv: slotAction.slot === "bedrock",
                restoreResendEnv: slotAction.slot === "resend",
                restoreTwilioEnv: slotAction.slot === "twilio",
                restoreSupabaseAuthHookEnv:
                  slotAction.slot === "supabaseAuthHook",
              }
            : {
                defaultProvider: platformProvider,
                defaultModel:
                  platformModel === AUTO_MODEL_VALUE ? null : platformModel,
                clearDefaultModel: platformModel === AUTO_MODEL_VALUE,
                cartesiaSecret: cartesiaSecret.trim() || undefined,
                openaiSecret: openaiSecret.trim() || undefined,
                openrouterSecret: openrouterSecret.trim() || undefined,
                anthropicSecret: anthropicSecret.trim() || undefined,
                awsAccessKeyId: awsAccessKeyId.trim() || undefined,
                awsSecretAccessKey: awsSecretAccessKey.trim() || undefined,
                awsRegion: awsRegion.trim() || undefined,
                resendSecret: resendSecret.trim() || undefined,
                twilioAccountSid: twilioAccountSid.trim() || undefined,
                twilioAuthToken: twilioAuthToken.trim() || undefined,
                supabaseAuthHookSecret:
                  supabaseAuthHookSecret.trim() || undefined,
                intakeVoiceProvider: intakeVoiceProvider.trim() || null,
                intakeCartesiaModel: intakeCartesiaModel.trim() || null,
                intakeCartesiaSttModel: intakeCartesiaSttModel.trim() || null,
                intakeCartesiaVoiceId: intakeCartesiaVoiceId.trim() || null,
                intakeCartesiaApiVersion:
                  intakeCartesiaApiVersion.trim() || null,
                intakeOpenAiTtsModel: intakeOpenAiTtsModel.trim() || null,
                intakeOpenAiTtsVoice: intakeOpenAiTtsVoice.trim() || null,
                emailFrom: emailFrom.trim() || null,
                emailReplyTo: emailReplyTo.trim() || null,
                twilioPhoneNumber: twilioPhoneNumber.trim() || null,
                twilioWebhookBaseUrl: twilioWebhookBaseUrl.trim() || null,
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

      const nextPlatform = json.platformEnv as PlatformEnvStatus;
      setPlatformEnv(nextPlatform);
      setPlatformProvider(nextPlatform.defaultProvider);
      setPlatformModel(nextPlatform.defaultModel ?? AUTO_MODEL_VALUE);
      setAwsRegion(nextPlatform.awsRegion || "us-east-1");
      setIntakeVoiceProvider(nextPlatform.voice.voiceProvider ?? "");
      setIntakeCartesiaModel(nextPlatform.voice.cartesiaModel ?? "");
      setIntakeCartesiaSttModel(nextPlatform.voice.cartesiaSttModel ?? "");
      const nextVoiceId = nextPlatform.voice.cartesiaVoiceId ?? "";
      setIntakeCartesiaVoiceId(nextVoiceId);
      setCustomCartesiaVoiceMode(isCustomCartesiaVoiceId(nextVoiceId));
      setIntakeCartesiaApiVersion(nextPlatform.voice.cartesiaApiVersion ?? "");
      setIntakeOpenAiTtsModel(nextPlatform.voice.openAiTtsModel ?? "");
      setIntakeOpenAiTtsVoice(nextPlatform.voice.openAiTtsVoice ?? "");
      setEmailFrom(nextPlatform.email.from ?? "");
      setEmailReplyTo(nextPlatform.email.replyTo ?? "");
      setTwilioPhoneNumber(nextPlatform.twilio.phoneNumber ?? "");
      setTwilioWebhookBaseUrl(nextPlatform.twilio.webhookBaseUrl ?? "");
      clearDraftPlatformSecrets();
      setExpandedSlot(null);

      if (Array.isArray(json.organizations)) {
        const nextOrgs = json.organizations as SanitizedOrgAiSetting[];
        setOrganizations(nextOrgs);
        const refreshedSelected = nextOrgs.find(
          (o) => o.organizationId === selectedOrgId,
        );
        if (refreshedSelected && !refreshedSelected.hasCustomRouting) {
          syncFormForOrg(refreshedSelected);
        }
      }

      if (slotAction?.type === "delete") {
        const meta = EDITABLE_AI_KEY_ROWS.find(
          (m) => m.key === slotAction.slot,
        );
        const nextStatus = nextPlatform.aiKeyStatus[slotAction.slot];
        toast.success(
          nextStatus.envDisabled
            ? `Deleted ${meta?.label ?? slotAction.slot} key (server env var disabled)`
            : `Deleted ${meta?.label ?? slotAction.slot} key`,
        );
      } else if (slotAction?.type === "restoreEnv") {
        const meta = EDITABLE_AI_KEY_ROWS.find(
          (m) => m.key === slotAction.slot,
        );
        toast.success(
          `Restored ${meta?.label ?? slotAction.slot} from server env var`,
        );
      } else {
        toast.success("Platform AI defaults & keys updated");
      }
      invalidateWorkspaceOrgMetrics();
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
    ? currentProvider.models.includes(model)
      ? [...currentProvider.models]
      : [model, ...currentProvider.models].filter(Boolean)
    : [model].filter(Boolean);

  const selectedProviderHasPlatformKey = platformEnv.providers[provider];
  const activeRoutingCount = organizations.filter(
    (o) => o.hasCustomRouting,
  ).length;

  const selectedOrgTriggerLabel = selectedOrg
    ? `${selectedOrg.organizationName} (${formatOrgTypeLabel(selectedOrg.organizationType)})`
    : "Select organization";

  const submitOrgUpdate = async (options?: {
    resetToPlatformDefault?: boolean;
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
          options?.resetToPlatformDefault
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
        throw new Error(json.error ?? "Failed to update model routing");
      }

      const updated = json.settings as SanitizedOrgAiSetting;
      setOrganizations((prev) =>
        prev.map((item) =>
          item.organizationId === updated.organizationId ? updated : item,
        ),
      );
      syncFormForOrg(updated);
      toast.success(
        options?.resetToPlatformDefault
          ? `${updated.organizationName} reset to platform default routing`
          : `Updated AI model routing for ${updated.organizationName}`,
      );
      invalidateWorkspaceOrgMetrics(updated.organizationId);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to save model routing",
      );
    } finally {
      setSavingOrg(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-kicker">Super Admin</p>
          <ScopeBadge scope="platform" />
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-navy-950 px-2.5 py-0.5 text-[11px] font-medium text-white">
            <ShieldCheck className="h-3 w-3 shrink-0" />
            <span className="truncate">Restricted to {superAdminEmail}</span>
          </span>
        </div>
        <h1 className="heading-display mt-2 text-[25px] sm:text-[32px]">
          Platform AI Keys &amp; Model Routing
        </h1>
        <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-600 sm:text-[14.5px]">
          Manage Lawstack&apos;s platform-wide AI credentials and default
          provider/model. Keys saved here are encrypted at rest and take effect
          immediately across all workspaces. Personal connectors like Granola
          are configured per user in{" "}
          <Link
            href="/settings/integrations"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Settings → Integrations
          </Link>
          .
        </p>
      </div>

      {/* Platform Default AI & Editable API Keys */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Server className="h-4 w-4 shrink-0 text-primary" />
              Platform Default AI &amp; API Keys
            </CardTitle>
            <ScopeBadge scope="platform" />
          </div>
          <CardDescription>
            Shared credentials used by all workspaces unless routed to another
            configured provider below. Saved keys are encrypted at rest
            (AES-256-GCM) and override deployment environment variables;
            deleting any key disables it across the platform (env-backed keys
            can be restored anytime).
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Default AI Provider & Default Model */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="platform-default-provider">
                Default AI Provider
              </Label>
              <Select
                value={platformProvider}
                onValueChange={(value: string | null) => {
                  const nextProvider = (value ?? "openai") as AiProvider;
                  setPlatformProvider(nextProvider);
                  setPlatformModel(AUTO_MODEL_VALUE);
                }}
              >
                <SelectTrigger id="platform-default-provider" className="w-full">
                  <SelectValue>
                    {getProviderLabel(platformProvider)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PROVIDERS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!platformEnv.providers[platformProvider] && (
                <p className="flex items-center gap-1.5 text-xs text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Add a {getProviderShortLabel(platformProvider)} key below so
                  workspaces can use this provider.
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

          <div className="space-y-3">
            <p className="text-sm font-medium text-navy-950">
              Voice, email &amp; Twilio settings
            </p>
            <p className="text-xs text-ink-600">
              Non-secret options saved here override deployment environment
              variables. Leave blank to use env defaults or built-in fallbacks.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="intake-voice-provider" className="text-xs">
                  Voice provider override
                </Label>
                <Select
                  value={intakeVoiceProvider.trim() || VOICE_SETTING_AUTO_VALUE}
                  onValueChange={(v: string | null) =>
                    setIntakeVoiceProvider(
                      !v || v === VOICE_SETTING_AUTO_VALUE ? "" : v,
                    )
                  }
                >
                  <SelectTrigger id="intake-voice-provider" className="w-full">
                    <SelectValue>
                      {intakeVoiceProvider.trim() === "cartesia"
                        ? "Cartesia"
                        : intakeVoiceProvider.trim() === "openai"
                          ? "OpenAI"
                          : intakeVoiceProvider.trim() ||
                            "Automatic (Cartesia when keyed, else OpenAI)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={VOICE_SETTING_AUTO_VALUE}>
                      Automatic (Cartesia when keyed, else OpenAI)
                    </SelectItem>
                    {PLATFORM_VOICE_BACKEND_OPTIONS.map((backend) => (
                      <SelectItem key={backend} value={backend}>
                        {backend === "cartesia"
                          ? "Cartesia"
                          : "OpenAI"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intake-cartesia-model" className="text-xs">
                  Cartesia TTS model
                </Label>
                <Select
                  value={intakeCartesiaModel.trim() || VOICE_SETTING_AUTO_VALUE}
                  onValueChange={(v: string | null) =>
                    setIntakeCartesiaModel(
                      !v || v === VOICE_SETTING_AUTO_VALUE ? "" : v,
                    )
                  }
                >
                  <SelectTrigger id="intake-cartesia-model" className="w-full">
                    <SelectValue>
                      {intakeCartesiaModel.trim() ||
                        "Built-in default (sonic-3.5)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={VOICE_SETTING_AUTO_VALUE}>
                      Built-in default (sonic-3.5)
                    </SelectItem>
                    {CARTESIA_TTS_MODEL_OPTIONS.map((model) => (
                      <SelectItem key={model} value={model}>
                        {model}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intake-cartesia-stt" className="text-xs">
                  Cartesia STT model
                </Label>
                <Select
                  value={
                    intakeCartesiaSttModel.trim() || VOICE_SETTING_AUTO_VALUE
                  }
                  onValueChange={(v: string | null) =>
                    setIntakeCartesiaSttModel(
                      !v || v === VOICE_SETTING_AUTO_VALUE ? "" : v,
                    )
                  }
                >
                  <SelectTrigger id="intake-cartesia-stt" className="w-full">
                    <SelectValue>
                      {intakeCartesiaSttModel.trim() ||
                        "Built-in default (ink-whisper)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={VOICE_SETTING_AUTO_VALUE}>
                      Built-in default (ink-whisper)
                    </SelectItem>
                    {CARTESIA_STT_MODEL_OPTIONS.map((model) => (
                      <SelectItem key={model} value={model}>
                        {model}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intake-cartesia-voice-id" className="text-xs">
                  Cartesia voice ID
                </Label>
                {(() => {
                  const selectedVoiceValue = resolveCartesiaVoiceSelectValue(
                    intakeCartesiaVoiceId,
                    customCartesiaVoiceMode,
                  );
                  const selectedVoiceLabel =
                    selectedVoiceValue === VOICE_SETTING_AUTO_VALUE
                      ? "Built-in default voice"
                      : selectedVoiceValue === CUSTOM_CARTESIA_VOICE_VALUE
                        ? "Custom voice ID…"
                        : (CARTESIA_VOICE_PRESETS.find(
                            (preset) => preset.id === selectedVoiceValue,
                          )?.label ?? selectedVoiceValue);
                  return (
                    <>
                      <Select
                        value={selectedVoiceValue}
                        onValueChange={(v: string | null) => {
                          const next = applyCartesiaVoiceSelectChange(
                            v,
                            intakeCartesiaVoiceId,
                          );
                          setIntakeCartesiaVoiceId(next.voiceId);
                          setCustomCartesiaVoiceMode(next.customMode);
                        }}
                      >
                        <SelectTrigger
                          id="intake-cartesia-voice-id"
                          className="w-full"
                        >
                          <SelectValue>{selectedVoiceLabel}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={VOICE_SETTING_AUTO_VALUE}>
                            Built-in default voice
                          </SelectItem>
                          {CARTESIA_VOICE_PRESETS.map((preset) => (
                            <SelectItem key={preset.id} value={preset.id}>
                              {preset.label}
                            </SelectItem>
                          ))}
                          <SelectItem value={CUSTOM_CARTESIA_VOICE_VALUE}>
                            Custom voice ID…
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {selectedVoiceValue === CUSTOM_CARTESIA_VOICE_VALUE ? (
                        <Input
                          aria-label="Custom Cartesia voice UUID"
                          placeholder="00000000-0000-0000-0000-000000000000"
                          value={intakeCartesiaVoiceId}
                          onChange={(e) =>
                            setIntakeCartesiaVoiceId(e.target.value)
                          }
                          className="font-mono text-xs"
                        />
                      ) : null}
                    </>
                  );
                })()}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email-from" className="text-xs">
                  Email from
                </Label>
                <Input
                  id="email-from"
                  placeholder="Lawstack &lt;hello@yourdomain.com&gt;"
                  value={emailFrom}
                  onChange={(e) => setEmailFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email-reply-to" className="text-xs">
                  Email reply-to
                </Label>
                <Input
                  id="email-reply-to"
                  placeholder="support@yourdomain.com"
                  value={emailReplyTo}
                  onChange={(e) => setEmailReplyTo(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="twilio-phone" className="text-xs">
                  Twilio phone number (E.164)
                </Label>
                <Input
                  id="twilio-phone"
                  placeholder="+15551234567"
                  value={twilioPhoneNumber}
                  onChange={(e) => setTwilioPhoneNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="twilio-webhook-base" className="text-xs">
                  Twilio webhook base URL
                </Label>
                <Input
                  id="twilio-webhook-base"
                  placeholder="https://app.lawstack.com"
                  value={twilioWebhookBaseUrl}
                  onChange={(e) => setTwilioWebhookBaseUrl(e.target.value)}
                />
                <p className="text-[11px] text-ink-500">
                  When empty, falls back to NEXT_PUBLIC_SITE_URL or the Vercel
                  deployment host.
                </p>
              </div>
            </div>
          </div>

          <Separator />

          {/* Editable AI Keys */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-navy-950">
                Provider &amp; integration keys
              </p>
              <span className="inline-flex items-center gap-1 text-xs text-ink-500">
                <Lock className="h-3 w-3 shrink-0" />
                Write-only · encrypted at rest
              </span>
            </div>

            <div className="space-y-2.5">
              {EDITABLE_AI_KEY_ROWS.map((row) => {
                const status = platformEnv.aiKeyStatus[row.key];
                const badge = getCredentialBadge(status);
                const isExpanded = expandedSlot === row.key;
                const hasPendingInput =
                  row.key === "cartesia"
                    ? Boolean(cartesiaSecret.trim())
                    : row.key === "openai"
                      ? Boolean(openaiSecret.trim())
                      : row.key === "openrouter"
                        ? Boolean(openrouterSecret.trim())
                        : row.key === "anthropic"
                          ? Boolean(anthropicSecret.trim())
                          : row.key === "resend"
                            ? Boolean(resendSecret.trim())
                            : row.key === "twilio"
                              ? Boolean(
                                  twilioAccountSid.trim() ||
                                    twilioAuthToken.trim(),
                                )
                              : row.key === "supabaseAuthHook"
                                ? Boolean(supabaseAuthHookSecret.trim())
                                : Boolean(
                                    awsAccessKeyId.trim() ||
                                      awsSecretAccessKey.trim(),
                                  );

                return (
                  <div
                    key={row.key}
                    className="rounded-xl border border-border/60 bg-surface/65 p-3.5"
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
                              Unsaved
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-ink-600">
                          {row.description}
                        </p>
                        {status.source === "database" && status.hasEnvKey && (
                          <p className="text-[11px] text-ink-500">
                            Overriding server env var — deleting disables this
                            key.
                          </p>
                        )}
                        {status.envDisabled && status.hasEnvKey && (
                          <p className="text-[11px] text-ink-500">
                            Server env var disabled in Admin — add a key or
                            restore env.
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {(status.configured || status.hasDbKey) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={savingPlatform}
                            onClick={() =>
                              void submitPlatformUpdate({
                                type: "delete",
                                slot: row.key,
                              })
                            }
                            className="text-xs text-destructive hover:text-destructive"
                          >
                            <Trash2 className="mr-1 h-3 w-3" />
                            Delete
                          </Button>
                        )}
                        {status.envDisabled && status.hasEnvKey && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={savingPlatform}
                            onClick={() =>
                              void submitPlatformUpdate({
                                type: "restoreEnv",
                                slot: row.key,
                              })
                            }
                            className="text-xs text-ink-600 hover:text-navy-950"
                          >
                            <RotateCcw className="mr-1 h-3 w-3" />
                            Restore env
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
                                value={awsAccessKeyId}
                                onChange={(e) =>
                                  setAwsAccessKeyId(e.target.value)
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
                                  value={awsSecretAccessKey}
                                  onChange={(e) =>
                                    setAwsSecretAccessKey(e.target.value)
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
                                value={awsRegion}
                                onChange={(e) => setAwsRegion(e.target.value)}
                              />
                            </div>
                          </div>
                        ) : row.key === "twilio" ? (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <Label
                                htmlFor="platform-twilio-sid"
                                className="text-xs"
                              >
                                Twilio Account SID
                              </Label>
                              <Input
                                id="platform-twilio-sid"
                                type={showPlatformSecret ? "text" : "password"}
                                placeholder="AC..."
                                value={twilioAccountSid}
                                onChange={(e) =>
                                  setTwilioAccountSid(e.target.value)
                                }
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label
                                htmlFor="platform-twilio-token"
                                className="text-xs"
                              >
                                Twilio Auth Token
                              </Label>
                              <div className="flex gap-2">
                                <Input
                                  id="platform-twilio-token"
                                  type={
                                    showPlatformSecret ? "text" : "password"
                                  }
                                  placeholder="••••••••••••"
                                  value={twilioAuthToken}
                                  onChange={(e) =>
                                    setTwilioAuthToken(e.target.value)
                                  }
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  className="shrink-0"
                                  aria-label={
                                    showPlatformSecret
                                      ? "Hide token"
                                      : "Show token"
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
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <Label
                              htmlFor={`platform-secret-${row.key}`}
                              className="text-xs"
                            >
                              {row.label} Secret Key
                            </Label>
                            <div className="flex gap-2">
                              <Input
                                id={`platform-secret-${row.key}`}
                                type={showPlatformSecret ? "text" : "password"}
                                placeholder={
                                  status.configured
                                    ? "Enter a new key to replace…"
                                    : row.placeholder
                                }
                                value={
                                  row.key === "cartesia"
                                    ? cartesiaSecret
                                    : row.key === "openai"
                                      ? openaiSecret
                                      : row.key === "openrouter"
                                        ? openrouterSecret
                                        : row.key === "resend"
                                          ? resendSecret
                                          : row.key === "supabaseAuthHook"
                                            ? supabaseAuthHookSecret
                                            : anthropicSecret
                                }
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (row.key === "cartesia") {
                                    setCartesiaSecret(val);
                                  } else if (row.key === "openai") {
                                    setOpenaiSecret(val);
                                  } else if (row.key === "openrouter") {
                                    setOpenrouterSecret(val);
                                  } else if (row.key === "resend") {
                                    setResendSecret(val);
                                  } else if (row.key === "supabaseAuthHook") {
                                    setSupabaseAuthHookSecret(val);
                                  } else {
                                    setAnthropicSecret(val);
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="shrink-0"
                                aria-label={
                                  showPlatformSecret ? "Hide key" : "Show key"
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

            {platformEnv.updatedAt && (
              <p className="text-xs text-ink-500">
                Last saved by {platformEnv.updatedByEmail ?? "Super Admin"}
              </p>
            )}
          </div>

          <Separator />

          <p className="text-xs text-ink-500">
            Keep on Vercel (infrastructure only): DATABASE_URL, DIRECT_URL,
            NEXT_PUBLIC_SUPABASE_* , SUPABASE_SERVICE_ROLE_KEY,
            API_KEY_ENCRYPTION_SECRET, NEXT_PUBLIC_SITE_URL, optional
            CRON_SECRET.
          </p>
        </CardContent>
      </Card>

      {/* Organization model routing overrides */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <SlidersHorizontal className="h-4 w-4 shrink-0 text-primary" />
                  Organization AI Model Routing
                </CardTitle>
                <ScopeBadge scope="organization" />
                <Badge variant="outline" className="font-normal text-ink-500">
                  {activeRoutingCount === 0
                    ? "All using platform defaults"
                    : `${activeRoutingCount} custom`}
                </Badge>
              </div>
              <CardDescription>
                Optionally route a specific organization to a different
                provider, model, or temperature. Requests always use the
                platform keys configured above.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="shrink-0 text-xs text-ink-600"
              onClick={() => setRoutingOpen((prev) => !prev)}
            >
              {routingOpen ? (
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

        {routingOpen && (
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
                      <SelectValue>{getProviderLabel(provider)}</SelectValue>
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
                  {!selectedProviderHasPlatformKey && (
                    <p className="flex items-center gap-1.5 text-xs text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      No platform key is configured for{" "}
                      {getProviderShortLabel(provider)}. Requests will fall back
                      to the platform default (
                      {getProviderShortLabel(platformEnv.defaultProvider)})
                      until you add its key above.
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

                <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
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
                    Save Routing
                  </Button>
                  {selectedOrg.hasCustomRouting && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 w-full sm:h-9 sm:w-auto"
                      onClick={() =>
                        void submitOrgUpdate({ resetToPlatformDefault: true })
                      }
                      disabled={savingOrg}
                    >
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Reset to Platform Defaults
                    </Button>
                  )}
                </div>
              </>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
