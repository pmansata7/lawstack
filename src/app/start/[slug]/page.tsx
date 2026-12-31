import { notFound } from "next/navigation";
import { FirmIntakeSessionLoader } from "@/components/client-intake/firm-intake-session-loader";
import { PublicIntakeFlowLazy } from "@/components/client-intake/public-intake-flow-lazy";
import {
  findUsableFirmIntakeTokenForOrg,
  getOrganizationForPublicFirmIntake,
  readFirmIntakeCookieToken,
} from "@/lib/client-intake/firm-intake-session";
import { isPlatformClientIntakeAiConfigured } from "@/lib/client-intake/resolve-ai-provider";
import { getClientIntakeLinkByToken } from "@/lib/client-intake/validate-link";
import { getPublicIntakeMeta } from "@/lib/client-intake/service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Start intake — Lawstack",
  description: "Tell your law firm what happened — secure client intake.",
};

export default async function FirmPublicIntakePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [org, existingToken, intakeAvailable] = await Promise.all([
    getOrganizationForPublicFirmIntake(slug),
    readFirmIntakeCookieToken(),
    isPlatformClientIntakeAiConfigured(),
  ]);
  if (!org) notFound();

  const usableToken = await findUsableFirmIntakeTokenForOrg(org.id, existingToken);

  if (usableToken) {
    const link = await getClientIntakeLinkByToken(usableToken);
    const initialMeta = link ? await getPublicIntakeMeta(link) : null;
    return (
      <PublicIntakeFlowLazy
        token={usableToken}
        initialMeta={initialMeta}
        firmSlug={org.intakeSlug ?? slug}
      />
    );
  }

  return (
    <FirmIntakeSessionLoader
      slug={org.intakeSlug ?? slug}
      firmName={org.name}
      intakeAvailable={intakeAvailable}
    />
  );
}