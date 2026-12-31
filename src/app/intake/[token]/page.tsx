import { PublicIntakeFlowLazy } from "@/components/client-intake/public-intake-flow-lazy";
import {
  clientIntakeLinkError,
  getClientIntakeLinkByToken,
} from "@/lib/client-intake/validate-link";
import { getPublicIntakeMeta } from "@/lib/client-intake/service";
import { isIntakeAccessLocked } from "@/lib/client-intake/intake-access-token";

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
  // An intake opened before is locked: no intake details leave the server until the
  // tab shows its ticket or the client enters the emailed one-time code.
  if (isIntakeAccessLocked(link)) {
    return <PublicIntakeFlowLazy token={token} accessLocked />;
  }

  const initialMeta = await getPublicIntakeMeta(link);
  return <PublicIntakeFlowLazy token={token} initialMeta={initialMeta} />;
}