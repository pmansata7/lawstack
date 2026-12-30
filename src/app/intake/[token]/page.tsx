import { PublicIntakeFlowLazy } from "@/components/client-intake/public-intake-flow-lazy";
import {
  clientIntakeLinkError,
  getClientIntakeLinkByToken,
} from "@/lib/client-intake/validate-link";
import { getPublicIntakeMeta } from "@/lib/client-intake/service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Client intake — Lawstack",
  description: "Secure intake for your legal matter.",
};

export default async function ClientIntakePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const link = await getClientIntakeLinkByToken(token);
  const err = clientIntakeLinkError(link);
  if (!link || err === "not_found" || err === "revoked" || err === "expired") {
    return <PublicIntakeFlowLazy token={token} initialMeta={null} initialUnavailable />;
  }

  const initialMeta = await getPublicIntakeMeta(link);
  return <PublicIntakeFlowLazy token={token} initialMeta={initialMeta} />;
}