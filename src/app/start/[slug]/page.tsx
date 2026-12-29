import { notFound } from "next/navigation";
import { FirmIntakeSessionLoader } from "@/components/client-intake/firm-intake-session-loader";
import { PublicIntakeFlowLazy } from "@/components/client-intake/public-intake-flow-lazy";
import {
  findUsableFirmIntakeTokenForOrg,
  getOrganizationForPublicFirmIntake,
  readFirmIntakeCookieToken,
} from "@/lib/client-intake/firm-intake-session";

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
  const [org, existingToken] = await Promise.all([
    getOrganizationForPublicFirmIntake(slug),
    readFirmIntakeCookieToken(),
  ]);
  if (!org) notFound();

  const usableToken = await findUsableFirmIntakeTokenForOrg(org.id, existingToken);

  if (usableToken) {
    return <PublicIntakeFlowLazy token={usableToken} />;
  }

  return <FirmIntakeSessionLoader slug={org.intakeSlug ?? slug} firmName={org.name} />;
}