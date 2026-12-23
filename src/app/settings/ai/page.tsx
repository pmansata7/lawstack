import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";

export default async function AiSettingsPage() {
  const session = await getSession();
  if (!session) return null;

  const settings = await prisma.aiSetting.findUnique({
    where: { organizationId: session.orgId },
  });

  return (
    <div className="mx-auto max-w-4xl p-6 sm:p-8">
      <div className="mb-8">
        <p className="section-kicker">Configure</p>
        <h1 className="heading-display mt-1.5 text-[28px] sm:text-[32px]">
          AI Provider Settings
        </h1>
        <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-ink-600">
          Configure your AI provider for case intake, facts organization, legal
          analysis, complaint drafting, audio transcription (Whisper), and
          Granola transcript import.
        </p>
      </div>

      <AiSettingsForm
        initialSettings={{
          provider: settings?.provider ?? "openai",
          model: settings?.model ?? "gpt-4o",
          analysisModel: settings?.analysisModel ?? "",
          draftingModel: settings?.draftingModel ?? "",
          temperature: settings?.temperature ?? 0.7,
          hasApiKey: !!settings?.apiKey,
          hasGranolaApiKey: !!settings?.granolaApiKey,
        }}
      />
    </div>
  );
}
