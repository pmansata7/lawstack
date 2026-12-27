import { PublicIntakeFlowLazy } from "@/components/client-intake/public-intake-flow-lazy";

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
  return <PublicIntakeFlowLazy token={token} />;
}